// Server-side write path for the onboarding v3 narrative, shared by narrative.ts (autosave, undo)
// and ai-narrative.ts (generate / regenerate). Plain module taking the Supabase client, so the
// two "use server" files don't export it as a callable action.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { NARRATIVE_KEYS, type Narrative } from "./config";

type Client = SupabaseClient<Database>;
export type NarrativeReason = "generated" | "regenerated" | "autosave" | "undo";

export interface StoredNarrative {
  sections: Narrative;
  edited: boolean;
  source: "ai" | "template";
  updatedAt: string;
}

export function pickSections(n: Partial<Record<string, unknown>>): Narrative {
  return Object.fromEntries(NARRATIVE_KEYS.map((k) => [k, typeof n[k] === "string" ? (n[k] as string) : ""])) as Narrative;
}

export async function readNarrative(supabase: Client, projectId: string): Promise<StoredNarrative | null> {
  const { data, error } = await supabase.from("project_narratives").select("*").eq("project_id", projectId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { sections: pickSections(data), edited: data.edited, source: data.source, updatedAt: data.updated_at };
}

/**
 * Writes the narrative, records a version, and keeps projects.focal_question in step with the
 * narrative's focal question (so the rest of the app shows it). A focal edit clears
 * refined_focal_question, the same rule Settings already applied — otherwise every prompt reading
 * `refined ?? focal` would keep using the stale refined text.
 */
export async function writeNarrative(
  supabase: Client,
  projectId: string,
  sections: Narrative,
  opts: { edited: boolean; source: "ai" | "template"; reason: NarrativeReason; recordVersion?: boolean }
): Promise<StoredNarrative> {
  const { data: auth } = await supabase.auth.getUser();
  const updatedAt = new Date().toISOString();

  const { error } = await supabase.from("project_narratives").upsert(
    { project_id: projectId, ...sections, edited: opts.edited, source: opts.source, updated_at: updatedAt, updated_by: auth.user?.id ?? null },
    { onConflict: "project_id" }
  );
  if (error) throw error;

  if (opts.recordVersion !== false) {
    const { error: versionError } = await supabase.from("project_narrative_versions").insert({ project_id: projectId, sections, reason: opts.reason });
    if (versionError) throw versionError;
  }

  const focal = sections.focal.trim();
  if (focal) {
    const { data: project, error: projectError } = await supabase.from("projects").select("focal_question").eq("id", projectId).single();
    if (projectError) throw projectError;
    if (project.focal_question !== focal) {
      const { error: focalError } = await supabase
        .from("projects")
        .update({ focal_question: focal, refined_focal_question: null, updated_at: updatedAt })
        .eq("id", projectId);
      if (focalError) throw focalError;
    }
  }

  return { sections, edited: opts.edited, source: opts.source, updatedAt };
}

/**
 * Replaces the project's focal question from outside the story editor (Ask AI's "Use this" on a
 * sharpened question, PATCH /projects/:id/settings). With a story, it goes into the story's focal
 * question through writeNarrative, so it shows in Settings › Project, is kept as a version and
 * stays in step with projects.focal_question. Without a story yet, projects.focal_question is set
 * directly. Either way refined_focal_question is cleared, so `refined ?? focal` reads the new text.
 * Callers validate the text first.
 */
export async function replaceFocalQuestion(supabase: Client, projectId: string, focal: string): Promise<void> {
  const text = focal.trim();
  const current = await readNarrative(supabase, projectId);
  if (current) {
    await writeNarrative(supabase, projectId, { ...current.sections, focal: text }, { edited: true, source: current.source, reason: "autosave", recordVersion: true });
    return;
  }
  const { error } = await supabase
    .from("projects")
    .update({ focal_question: text, refined_focal_question: null, updated_at: new Date().toISOString() })
    .eq("id", projectId);
  if (error) throw error;
}
