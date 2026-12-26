"use server";

// GET/PATCH /projects/:id/settings — the Settings page's "Project" tab (page-settings.tsx),
// previously 100% cosmetic (defaultValue-only inputs, no save path at all). Also the write
// target for the Settings Ask AI's "Draft"/"Sharpen" focal-question suggestions
// (ai-settings-tasks.ts) once a user explicitly accepts one.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ValidationError } from "@/lib/ai/errors";
import type { Database } from "@/lib/supabase/types";
import { assertProjectRenameAvailable, duplicateNameError } from "@/lib/projects/name-guard";
import { isHorizon, isIndustry, MAX_FOCAL_LENGTH, MIN_FOCAL_LENGTH } from "@/lib/onboarding/config";
import { replaceFocalQuestion } from "@/lib/onboarding/narrative-store";

export type ProjectSettings = Pick<
  Database["public"]["Tables"]["projects"]["Row"],
  "id" | "name" | "focal_question" | "refined_focal_question" | "horizon" | "industry" | "summary"
>;

export interface ProjectSettingsPatch {
  name?: string;
  focal_question?: string;
  refined_focal_question?: string | null;
  horizon?: string;
  industry?: string;
  summary?: string;
}

export async function getProjectSettings(projectId: string): Promise<ProjectSettings> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("id, name, focal_question, refined_focal_question, horizon, industry, summary")
    .eq("id", projectId)
    .single();
  if (error) throw error;
  return data;
}

export async function updateProjectSettings(projectId: string, patch: ProjectSettingsPatch): Promise<ProjectSettings> {
  const supabase = createClient();

  const { data: current, error: currentError } = await supabase
    .from("projects")
    .select("focal_question, refined_focal_question")
    .eq("id", projectId)
    .single();
  if (currentError) throw currentError;

  // The real risk: focal_question is not-null with no fallback anywhere downstream, unlike
  // refined_focal_question (every AI prompt already falls back to focal_question when it's
  // null — that's the intentional Step 1 gate signal, not a bug). Blanking focal_question
  // itself with no refined replacement in play would leave nothing for any prompt to read.
  const effectiveFocalQuestion = patch.focal_question !== undefined ? patch.focal_question : current.focal_question;
  const effectiveRefined = patch.refined_focal_question !== undefined ? patch.refined_focal_question : current.refined_focal_question;
  if (!effectiveFocalQuestion?.trim() && !effectiveRefined?.trim()) {
    throw new ValidationError("Focal question can't be emptied without a refined replacement — Step 1 and every AI prompt in this project depend on it.");
  }

  if (patch.name !== undefined) {
    patch = { ...patch, name: patch.name.trim() };
    if (!patch.name) throw new ValidationError("Give the project a name.");
    await assertProjectRenameAvailable(supabase, projectId, patch.name);
  }
  // Same rules as Settings › Project and onboarding (onboarding-v3.ts's updateProjectBasics).
  if (patch.horizon !== undefined && !isHorizon(patch.horizon)) throw new ValidationError("Choose one of the four time horizons.");
  if (patch.industry !== undefined && !isIndustry(patch.industry)) throw new ValidationError("Choose an industry from the list.");

  // A new focal question goes through the story, like every other focal-question change
  // (replaceFocalQuestion), so the story and projects.focal_question can't disagree. Applied
  // first: it clears refined_focal_question, which an explicit one in this patch then sets.
  const { focal_question: focal, ...rest } = patch;
  if (focal !== undefined && focal.trim()) {
    if (focal.trim().length < MIN_FOCAL_LENGTH || focal.trim().length > MAX_FOCAL_LENGTH) {
      throw new ValidationError(`The focal question must be ${MIN_FOCAL_LENGTH}–${MAX_FOCAL_LENGTH} characters.`);
    }
    await replaceFocalQuestion(supabase, projectId, focal);
  }
  const columns = focal !== undefined && !focal.trim() ? { ...rest, focal_question: focal } : rest;

  const { data, error } = await supabase
    .from("projects")
    .update({ ...columns, updated_at: new Date().toISOString() })
    .eq("id", projectId)
    .select("id, name, focal_question, refined_focal_question, horizon, industry, summary")
    .single();
  if (error) throw duplicateNameError(error);

  revalidatePath("/settings");
  return data;
}
