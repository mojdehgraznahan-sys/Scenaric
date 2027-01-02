"use server";

// Onboarding v3 narrative ("Your story") — read, autosave and undo. Generation lives in
// ai-narrative.ts. Every write goes through lib/onboarding/narrative-store.ts, which also keeps
// projects.focal_question in step with the narrative's focal question.
import { createClient } from "@/lib/supabase/server";
import { ValidationError } from "@/lib/ai/errors";
import { MAX_FOCAL_LENGTH, MIN_FOCAL_LENGTH } from "@/lib/onboarding/config";
import { pickSections, readNarrative, replaceFocalQuestion, writeNarrative, type StoredNarrative } from "@/lib/onboarding/narrative-store";
import { revalidatePath } from "next/cache";

const MAX_SECTION_LENGTH = 4000;
// Autosave fires ~700 ms after typing stops; recording a version on every save would flush the
// 20-version history (and with it the pre-regenerate version "Undo regenerate" needs) within a
// minute of typing. So an autosave records a version at most this often.
const AUTOSAVE_VERSION_INTERVAL_MS = 5 * 60 * 1000;

export async function getNarrative(projectId: string): Promise<StoredNarrative | null> {
  return readNarrative(createClient(), projectId);
}

export async function saveNarrative(projectId: string, sections: Record<string, string>): Promise<StoredNarrative> {
  const clean = pickSections(sections);
  for (const [k, v] of Object.entries(clean)) {
    if (v.length > MAX_SECTION_LENGTH) throw new ValidationError(`"${k}" is too long (max ${MAX_SECTION_LENGTH} characters).`);
  }
  if (clean.focal.trim().length > MAX_FOCAL_LENGTH) throw new ValidationError(`The focal question can be at most ${MAX_FOCAL_LENGTH} characters.`);

  const supabase = createClient();
  const current = await readNarrative(supabase, projectId);
  const { data: last } = await supabase
    .from("project_narrative_versions")
    .select("created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const recordVersion = !last || Date.now() - new Date(last.created_at).getTime() > AUTOSAVE_VERSION_INTERVAL_MS;

  return writeNarrative(supabase, projectId, clean, { edited: true, source: current?.source ?? "ai", reason: "autosave", recordVersion });
}

/**
 * "Undo regenerate": restore the narrative as it was just before the most recent regenerate.
 * generateNarrative snapshots the outgoing text as a version right before it overwrites it, so
 * that snapshot is the version immediately preceding the latest 'regenerated' one.
 */
export async function undoRegenerate(projectId: string): Promise<StoredNarrative> {
  const supabase = createClient();
  const { data: versions, error } = await supabase
    .from("project_narrative_versions")
    .select("sections, reason, created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  const i = versions.findIndex((v) => v.reason === "regenerated");
  const before = i >= 0 ? versions[i + 1] : undefined;
  if (!before) throw new ValidationError("There's no earlier version to go back to.");

  const current = await readNarrative(supabase, projectId);
  return writeNarrative(supabase, projectId, pickSections(before.sections), { edited: true, source: current?.source ?? "ai", reason: "undo" });
}

/**
 * "Write it myself" / "Start over in my own words" (beta feedback 2027-01-01): the story's sections
 * are cleared for the team to write in their own words, keeping the focal question, which the
 * whole project depends on. The story as it was is kept as a version first, and the cleared one is
 * recorded as a "regenerated" version, so undoRegenerate above brings the old one back, exactly
 * as it does after an AI rewrite. With no story yet, it starts an empty one (with the project's
 * focal question, if it has one) that the editor then fills in.
 */
export async function startStoryInOwnWords(projectId: string): Promise<StoredNarrative> {
  const supabase = createClient();
  const current = await readNarrative(supabase, projectId);
  let focal = current?.sections.focal ?? "";
  if (!current) {
    const { data: project, error } = await supabase.from("projects").select("focal_question, refined_focal_question").eq("id", projectId).single();
    if (error) throw error;
    focal = project.refined_focal_question || project.focal_question || "";
  }
  const blank = pickSections({ focal });

  if (current) {
    // Keep what was there as the version Undo goes back to.
    await writeNarrative(supabase, projectId, current.sections, { edited: current.edited, source: current.source, reason: "autosave" });
  }
  const written = await writeNarrative(supabase, projectId, blank, { edited: true, source: current?.source ?? "template", reason: current ? "regenerated" : "generated" });
  revalidatePath("/settings");
  revalidatePath("/setup");
  return written;
}

/**
 * Ask AI's "Use this" on a sharpened focal question (Settings): it becomes the project's focal
 * question, in the story when there is one (see replaceFocalQuestion), not a separate "refined"
 * question the story never showed and the next story edit silently dropped.
 */
export async function applyFocalQuestion(projectId: string, focal: string): Promise<void> {
  const text = (focal ?? "").trim();
  if (text.length < MIN_FOCAL_LENGTH || text.length > MAX_FOCAL_LENGTH) {
    throw new ValidationError(`The focal question must be ${MIN_FOCAL_LENGTH}–${MAX_FOCAL_LENGTH} characters.`);
  }
  await replaceFocalQuestion(createClient(), projectId, text);
  revalidatePath("/settings");
}
