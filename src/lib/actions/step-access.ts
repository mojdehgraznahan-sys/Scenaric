"use server";

// Which steps are open yet, for the nav, Home and the app shell (rules: lib/step-access.ts).
// A handful of small reads, fetched when the project or the page changes.
import { createClient } from "@/lib/supabase/server";
import { computeStepAccess, type StepAccess } from "@/lib/step-access";
import { placeableForceCount } from "@/lib/step-readiness";
import { toStepStatus } from "@/lib/step-tracker";

export async function getStepAccess(projectId: string): Promise<StepAccess> {
  const supabase = createClient();
  const [statusRes, projectRes, answersRes, signalsRes, axesRes, futuresRes] = await Promise.all([
    supabase.rpc("compute_step_status", { p_project_id: projectId }),
    supabase.from("projects").select("focal_question, refined_focal_question").eq("id", projectId).single(),
    supabase.from("onboarding_answers").select("completed_at").eq("project_id", projectId).maybeSingle(),
    supabase.from("signals").select("pole_a, pole_b").eq("project_id", projectId),
    supabase.from("axes").select("id").eq("project_id", projectId).eq("is_active", true).not("x_signal_id", "is", null).not("y_signal_id", "is", null).limit(1),
    supabase.from("scenarios").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("is_archived", false),
  ]);
  for (const r of [statusRes, projectRes, answersRes, signalsRes, axesRes, futuresRes]) if (r.error) throw r.error;

  const focal = (projectRes.data!.refined_focal_question || projectRes.data!.focal_question || "").trim();
  // Setup is finished when onboarding was completed. Projects from before onboarding (no answers
  // row) count once they have a focal question, so nobody who set up the old way is locked out.
  const answers = answersRes.data;
  const setupComplete = answers ? !!answers.completed_at : focal.length > 0;

  return computeStepAccess({
    setupComplete,
    setupRoute: answers && !answers.completed_at ? `/onboarding?project=${projectId}` : "/setup",
    done: toStepStatus(statusRes.data),
    placeableSignals: placeableForceCount((signalsRes.data ?? []).map((s) => ({ poleA: s.pole_a, poleB: s.pole_b }))),
    hasAxes: (axesRes.data ?? []).length > 0,
    futures: futuresRes.count ?? 0,
  });
}
