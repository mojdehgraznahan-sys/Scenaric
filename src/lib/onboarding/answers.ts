// One mapping from an onboarding_answers row to the OnboardingAnswers token shape, shared by
// getOnboardingAnswers (actions/projects.ts, "use server" — so it can't export this itself) and
// the client-injected cores (choices/draft-core.ts) that read the row with their own client.
import type { Database } from "@/lib/supabase/types";
import type { OnboardingAnswers } from "@/lib/actions/projects";

export type OnboardingAnswersRow = Database["public"]["Tables"]["onboarding_answers"]["Row"];

export function toOnboardingAnswers(data: OnboardingAnswersRow): OnboardingAnswers {
  return {
    companyName: data.company_name,
    awake: data.keeps_awake,
    decision: data.decision_5to10yr,
    owner: data.owner_and_deadline,
    stakes: data.if_wrong_breaks,
    o1: data.oracle_q1,
    o2: data.oracle_q2,
    o3: data.oracle_q3,
    good: data.best_case_and_path,
    bad: data.worst_case_and_pivots,
    turns: data.turning_points,
    given: data.inevitable,
    open: data.genuinely_uncertain,
    actors: data.dependencies,
    uncert: data.uncertain_most,
    know: data.need_to_know,
    completedAt: data.completed_at,
  };
}
