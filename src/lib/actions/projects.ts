"use server";

// Project CRUD — backend build order §14 item 1. RLS (supabase/migrations/0003_rls.sql)
// scopes every query to the caller's org; no manual org/user filtering needed here.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { validateOnboardingAnswerPatch } from "@/lib/onboarding/validate";
import { toOnboardingAnswers } from "@/lib/onboarding/answers";
import { DEFAULT_HORIZON, isHorizon, isIndustry } from "@/lib/onboarding/config";
import type { Database } from "@/lib/supabase/types";
import { ValidationError } from "@/lib/ai/errors";
import { nextCopyName } from "@/lib/projects/name";
import { assertProjectNameAvailable, assertProjectRenameAvailable, duplicateNameError, orgProjectNames } from "@/lib/projects/name-guard";

// company (0060) is omitted: list_projects_with_progress returns a fixed column list without it.
export type ProjectRow = Omit<Database["public"]["Tables"]["projects"]["Row"], "company">;

// steps_complete is server-derived (§13 / build order §14 item 2) — list_projects_with_progress
// (supabase/migrations/0005_steps_complete_gate.sql) computes it fresh from real child-table
// data on every call rather than reading the (otherwise-stale) stored column.
export async function listProjects(): Promise<ProjectRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("list_projects_with_progress");
  if (error) throw error;
  return data;
}

async function currentOrgId(): Promise<string> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  // current_org_id() rather than profiles.org_id: while a super admin is inside view-as (0057)
  // new projects belong to the org being viewed, matching every RLS policy.
  const { data, error } = await supabase.rpc("current_org_id");
  if (error) throw error;
  if (!data) throw new Error("No organization for the current user.");
  return data;
}

// Onboarding's Step 1 four-block interview answers (focal-interview-blocks.ts /
// OnboardingState's blockA-D in store.tsx) — passed through from launch() so they survive
// past the wizard instead of being dropped, per SIGNALS_ASK_AI_PROMPTS.md's need for this
// data on the Signals page well after onboarding is over. All fields optional/nullable:
// any block (or individual optional question within it) may have been skipped.
export interface OnboardingAnswersInput {
  companyName?: string | null;
  blockA?: { keepsAwake?: string; decision5to10yr?: string; ownerAndDeadline?: string; ifWrongBreaks?: string };
  blockB?: { oracleQ1?: string; oracleQ2?: string; oracleQ3?: string };
  blockC?: { bestCaseAndPath?: string; worstCaseAndPivots?: string; turningPoints?: string };
  blockD?: { inevitable?: string; genuinelyUncertain?: string; dependencies?: string };
}

// Blank onboarding answers (e.g. "" for a skipped question) are stored as null, not "" —
// lets buildSignalsContext/per-chip gating tell "unanswered" apart from "answered blank".
function blankToNull(v: string | undefined | null): string | null {
  return v && v.trim() ? v : null;
}

export async function createProject(input: {
  name: string;
  focal_question?: string;
  refined_focal_question?: string | null;
  horizon?: string;
  industry?: string;
  summary?: string;
  onboardingAnswers?: OnboardingAnswersInput;
}): Promise<ProjectRow> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const org_id = await currentOrgId();
  const name = (input.name ?? "").trim();
  if (!name) throw new ValidationError("Give the project a name.");
  await assertProjectNameAvailable(supabase, org_id, name);
  const { data, error } = await supabase
    .from("projects")
    .insert({
      org_id,
      name,
      focal_question: input.focal_question || "",
      refined_focal_question: input.refined_focal_question ?? null,
      // 0060 constrains both columns: anything outside the v3 lists becomes the default horizon /
      // no industry (Settings › Project then asks for it), never an invalid value.
      horizon: isHorizon(input.horizon) ? input.horizon : DEFAULT_HORIZON,
      industry: isIndustry(input.industry) ? input.industry : null,
      summary: input.summary || "",
      created_by: user?.id,
    })
    .select()
    .single();
  if (error) throw duplicateNameError(error);

  const a = input.onboardingAnswers;
  if (a) {
    const { error: answersError } = await supabase.from("onboarding_answers").insert({
      project_id: data.id,
      company_name: blankToNull(a.companyName),
      keeps_awake: blankToNull(a.blockA?.keepsAwake),
      decision_5to10yr: blankToNull(a.blockA?.decision5to10yr),
      owner_and_deadline: blankToNull(a.blockA?.ownerAndDeadline),
      if_wrong_breaks: blankToNull(a.blockA?.ifWrongBreaks),
      oracle_q1: blankToNull(a.blockB?.oracleQ1),
      oracle_q2: blankToNull(a.blockB?.oracleQ2),
      oracle_q3: blankToNull(a.blockB?.oracleQ3),
      best_case_and_path: blankToNull(a.blockC?.bestCaseAndPath),
      worst_case_and_pivots: blankToNull(a.blockC?.worstCaseAndPivots),
      turning_points: blankToNull(a.blockC?.turningPoints),
      inevitable: blankToNull(a.blockD?.inevitable),
      genuinely_uncertain: blankToNull(a.blockD?.genuinelyUncertain),
      dependencies: blankToNull(a.blockD?.dependencies),
    });
    if (answersError) throw answersError;
  }

  revalidatePath("/projects");
  return data;
}

// Read-side counterpart to createProject's onboarding_answers insert above. Field names here
// match SIGNALS_ASK_AI_PROMPTS.md's token names ({awake}, {o1}, {given}, {actors}, ...) rather
// than the DB's blockA-D-derived column names, since this is the shape AI prompt builders
// (buildSignalsContext, Phase 1+) actually want to interpolate from.
export interface OnboardingAnswers {
  companyName: string | null;
  awake: string | null;
  decision: string | null;
  owner: string | null;
  stakes: string | null;
  o1: string | null;
  o2: string | null;
  o3: string | null;
  good: string | null;
  bad: string | null;
  turns: string | null;
  given: string | null;
  open: string | null;
  actors: string | null;
  // Onboarding v3 (0060): "most unsure about" and "need to know today". Older projects had
  // their second/third future questions and "genuinely uncertain" folded into `uncert`.
  uncert: string | null;
  know: string | null;
  /** Null while an onboarding v3 setup is still in progress. */
  completedAt: string | null;
}

// Only ever touches onboarding_answers — never projects.focal_question/refined_focal_question,
// so editing these answers can't silently rewrite the (possibly AI-refined) focal question
// everything else in the app reads. Upserts rather than requiring an existing row: a project
// created before the onboarding_answers table existed, or whose createProject call skipped
// onboardingAnswers, has no row yet — the first edit here creates one. Postgres's
// ON CONFLICT DO UPDATE only sets the columns actually passed, so this is a true merge against
// whatever other blocks' answers are already there, never a full-row overwrite.
export async function updateOnboardingAnswers(projectId: string, patch: Record<string, string>): Promise<OnboardingAnswers> {
  const { clean } = validateOnboardingAnswerPatch(patch);

  const supabase = createClient();
  // Explicit token-id -> column assignment (the exact reverse of getOnboardingAnswers's mapping
  // below), rather than a dynamic Record keyed by computed column name — keeps this checked
  // against onboarding_answers' real Insert type instead of silently accepting an unknown column.
  const row: Database["public"]["Tables"]["onboarding_answers"]["Insert"] = { project_id: projectId };
  if ("awake" in clean) row.keeps_awake = clean.awake;
  if ("decision" in clean) row.decision_5to10yr = clean.decision;
  if ("owner" in clean) row.owner_and_deadline = clean.owner;
  if ("stakes" in clean) row.if_wrong_breaks = clean.stakes;
  if ("o1" in clean) row.oracle_q1 = clean.o1;
  if ("o2" in clean) row.oracle_q2 = clean.o2;
  if ("o3" in clean) row.oracle_q3 = clean.o3;
  if ("good" in clean) row.best_case_and_path = clean.good;
  if ("bad" in clean) row.worst_case_and_pivots = clean.bad;
  if ("turns" in clean) row.turning_points = clean.turns;
  if ("given" in clean) row.inevitable = clean.given;
  if ("open" in clean) row.genuinely_uncertain = clean.open;
  if ("actors" in clean) row.dependencies = clean.actors;
  if ("uncert" in clean) row.uncertain_most = clean.uncert;
  if ("know" in clean) row.need_to_know = clean.know;

  const { data: auth } = await supabase.auth.getUser();
  row.updated_at = new Date().toISOString();
  row.updated_by = auth.user?.id ?? null;

  const { data, error } = await supabase.from("onboarding_answers").upsert(row, { onConflict: "project_id" }).select("*").single();
  if (error) throw error;

  revalidatePath("/settings");
  return toOnboardingAnswers(data);
}

export async function getOnboardingAnswers(projectId: string): Promise<OnboardingAnswers | null> {
  const supabase = createClient();
  const { data, error } = await supabase.from("onboarding_answers").select("*").eq("project_id", projectId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return toOnboardingAnswers(data);
}

export async function renameProject(id: string, rawName: string): Promise<ProjectRow> {
  const name = (rawName ?? "").trim();
  if (!name) throw new ValidationError("Give the project a name.");
  const supabase = createClient();
  await assertProjectRenameAvailable(supabase, id, name);
  const { data, error } = await supabase
    .from("projects")
    .update({ name, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw duplicateNameError(error);
  revalidatePath("/projects");
  return data;
}

export async function duplicateProject(id: string): Promise<ProjectRow> {
  const supabase = createClient();
  const { data: source, error: readError } = await supabase.from("projects").select("*").eq("id", id).single();
  if (readError) throw readError;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("projects")
    .insert({
      org_id: source.org_id,
      // "X (Copy)", or "X (Copy 2)", … when an earlier copy already has that name.
      name: nextCopyName(source.name, (await orgProjectNames(supabase, source.org_id)).map((p) => p.name)),
      focal_question: source.focal_question,
      horizon: source.horizon,
      industry: source.industry,
      summary: source.summary,
      created_by: user?.id,
    })
    .select()
    .single();
  if (error) throw duplicateNameError(error);
  revalidatePath("/projects");
  return data;
}

export async function setProjectArchived(id: string, archived: boolean): Promise<ProjectRow> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("projects")
    .update({ archived, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  revalidatePath("/projects");
  return data;
}

export async function deleteProject(id: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) throw error;
  revalidatePath("/projects");
}
