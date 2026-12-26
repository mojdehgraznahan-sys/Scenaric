"use server";

// Onboarding v3 (design/handoff/2026-12-25) — the project basics and answers, shared by the new
// onboarding and Settings › Project.
//
// The project row is created at "Start the story" (step 1), not at the end: answers autosave as
// the user types, and industry research needs a project to attach to. Until completeOnboarding
// runs, onboarding_answers.completed_at stays null — Projects lists it as "Finish setup" and
// /onboarding?project=<id> resumes it.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ValidationError } from "@/lib/ai/errors";
import { getOnboardingAnswers, updateOnboardingAnswers, type OnboardingAnswers } from "./projects";
import { getNarrative } from "./narrative";
import { getLatestIndustryResearch, type IndustryResearch } from "./ai-industry-research";
import { ANSWER_KEYS, DEFAULT_HORIZON, isHorizon, isIndustry, MIN_FOCAL_LENGTH, type Answers, type Horizon, type Industry } from "@/lib/onboarding/config";
import type { StoredNarrative } from "@/lib/onboarding/narrative-store";
import { assertProjectNameAvailable, assertProjectRenameAvailable, duplicateNameError } from "@/lib/projects/name-guard";

export interface ProjectBasics {
  id: string;
  name: string;
  horizon: Horizon;
  company: string | null;
  /** Null = not chosen yet. Required in the app; only the user's own choice ever sets it. */
  industry: Industry | null;
  focalQuestion: string;
}

export interface SetupState {
  basics: ProjectBasics;
  answers: Answers;
  completedAt: string | null;
  narrative: StoredNarrative | null;
  research: IndustryResearch | null;
}

const MAX_NAME = 120;
const MAX_COMPANY = 120;

function cleanName(raw: string): string {
  const name = (raw ?? "").trim();
  if (name.length < 2) throw new ValidationError("Give the project a name.");
  if (name.length > MAX_NAME) throw new ValidationError(`Keep the project name under ${MAX_NAME} characters.`);
  return name;
}

function cleanCompany(raw: string | null | undefined): string | null {
  const company = (raw ?? "").trim();
  if (company.length > MAX_COMPANY) throw new ValidationError(`Keep the company name under ${MAX_COMPANY} characters.`);
  return company || null;
}

function answersFrom(o: OnboardingAnswers | null): Answers {
  if (!o) return {};
  const out: Answers = {};
  for (const k of ANSWER_KEYS) {
    const v = o[k];
    if (v) out[k] = v;
  }
  return out;
}

/** "Start the story": creates the project and its (not yet completed) answers row. */
export async function createSetupProject(input: { name: string; horizon: string; company?: string | null; industry: string }): Promise<ProjectBasics> {
  const name = cleanName(input.name);
  if (!isIndustry(input.industry)) throw new ValidationError("Choose an industry to continue.");
  const horizon = isHorizon(input.horizon) ? input.horizon : DEFAULT_HORIZON;
  const company = cleanCompany(input.company);

  const supabase = createClient();
  const [{ data: auth }, { data: orgId, error: orgError }] = await Promise.all([supabase.auth.getUser(), supabase.rpc("current_org_id")]);
  if (orgError) throw orgError;
  if (!orgId) throw new Error("No organization for the current user.");
  await assertProjectNameAvailable(supabase, orgId, name);

  const { data: project, error } = await supabase
    .from("projects")
    .insert({ org_id: orgId, name, horizon, industry: input.industry, company, focal_question: "", summary: "", created_by: auth.user?.id })
    .select("id, name, horizon, company, industry, focal_question")
    .single();
  if (error) throw duplicateNameError(error);

  const { error: answersError } = await supabase
    .from("onboarding_answers")
    .insert({ project_id: project.id, company_name: company, completed_at: null, updated_by: auth.user?.id ?? null });
  if (answersError) throw answersError;

  revalidatePath("/projects");
  return toBasics(project);
}

function toBasics(p: { id: string; name: string; horizon: string; company: string | null; industry: string | null; focal_question: string }): ProjectBasics {
  return {
    id: p.id,
    name: p.name,
    horizon: isHorizon(p.horizon) ? p.horizon : DEFAULT_HORIZON,
    company: p.company,
    industry: isIndustry(p.industry) ? p.industry : null,
    focalQuestion: p.focal_question,
  };
}

/** Autosave for the basics (onboarding step 1 after creation, and Settings › Project). */
export async function updateProjectBasics(
  projectId: string,
  patch: { name?: string; horizon?: string; company?: string | null; industry?: string }
): Promise<ProjectBasics> {
  const update: { name?: string; horizon?: Horizon; company?: string | null; industry?: Industry; updated_at: string } = { updated_at: new Date().toISOString() };
  if (patch.name !== undefined) update.name = cleanName(patch.name);
  if (patch.horizon !== undefined) {
    if (!isHorizon(patch.horizon)) throw new ValidationError("Choose one of the four time horizons.");
    update.horizon = patch.horizon;
  }
  if (patch.company !== undefined) update.company = cleanCompany(patch.company);
  // Industry can be chosen or changed, never cleared: it's required.
  if (patch.industry !== undefined) {
    if (!isIndustry(patch.industry)) throw new ValidationError("Choose an industry. It's required, and research and scenarios depend on it.");
    update.industry = patch.industry;
  }

  const supabase = createClient();
  if (update.name !== undefined) await assertProjectRenameAvailable(supabase, projectId, update.name);
  const { data, error } = await supabase.from("projects").update(update).eq("id", projectId).select("id, name, horizon, company, industry, focal_question").single();
  if (error) throw duplicateNameError(error);

  // Older AI prompts read the company from onboarding_answers.company_name — keep it in step.
  if (patch.company !== undefined) {
    const { error: companyError } = await supabase.from("onboarding_answers").upsert({ project_id: projectId, company_name: update.company ?? null }, { onConflict: "project_id" });
    if (companyError) throw companyError;
  }

  revalidatePath("/projects");
  revalidatePath("/settings");
  return toBasics(data);
}

/** Answers autosave (500 ms debounce in onboarding; per-set save in Settings). Only the keys sent change. */
export async function saveAnswers(projectId: string, patch: Answers): Promise<Answers> {
  const sent: Record<string, string> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (!(ANSWER_KEYS as readonly string[]).includes(k)) throw new ValidationError(`"${k}" is not an onboarding question.`);
    sent[k] = v ?? "";
  }
  return answersFrom(await updateOnboardingAnswers(projectId, sent));
}

/** Everything onboarding needs to resume, and Settings › Project needs to render. */
export async function getSetupState(projectId: string): Promise<SetupState> {
  const supabase = createClient();
  const [{ data: project, error }, answers, narrative, research] = await Promise.all([
    supabase.from("projects").select("id, name, horizon, company, industry, focal_question").eq("id", projectId).single(),
    getOnboardingAnswers(projectId),
    getNarrative(projectId),
    getLatestIndustryResearch(projectId),
  ]);
  if (error) throw error;
  return {
    basics: toBasics({ ...project, company: project.company ?? answers?.companyName ?? null }),
    answers: answersFrom(answers),
    // A project from before onboarding_answers existed has no row: it's long since set up.
    completedAt: answers ? answers.completedAt : new Date(0).toISOString(),
    narrative,
    research,
  };
}

/**
 * The last onboarding step ("Draft my driving forces"): saves the focal question and summary and
 * marks setup complete. The client then drafts strategic choices and the story's driving forces,
 * the same way the old onboarding kicked off choices without awaiting them.
 */
export async function completeOnboarding(projectId: string): Promise<void> {
  const supabase = createClient();
  const narrative = await getNarrative(projectId);
  if (!narrative) throw new ValidationError("Write your story first.");
  const focal = narrative.sections.focal.trim();
  if (focal.length < MIN_FOCAL_LENGTH) throw new ValidationError(`Your focal question needs at least ${MIN_FOCAL_LENGTH} characters.`);

  const { error: projectError } = await supabase
    .from("projects")
    .update({ focal_question: focal, refined_focal_question: null, summary: narrative.sections.situation.trim(), updated_at: new Date().toISOString() })
    .eq("id", projectId);
  if (projectError) throw projectError;

  const { error: answersError } = await supabase
    .from("onboarding_answers")
    .update({ completed_at: new Date().toISOString() })
    .eq("project_id", projectId);
  if (answersError) throw answersError;

  revalidatePath("/projects");
}

/** Project ids whose setup was started but not finished — Projects shows them as "Finish setup". */
export async function listUnfinishedSetups(): Promise<string[]> {
  const supabase = createClient();
  const { data, error } = await supabase.from("onboarding_answers").select("project_id").is("completed_at", null);
  if (error) throw error;
  return data.map((r) => r.project_id);
}
