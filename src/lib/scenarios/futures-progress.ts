// How far a project's Futures step has got — the same rule as compute_step_status()'s
// 'futures' (0065_futures_step_reads_futures_narratives.sql), for the code paths that need the
// numbers rather than just done/not done: Home's "next step" card (dashboard-recommendations.ts)
// and strict-mode strategy generation (ai-strategy.ts).
//
// Current scenarios = not archived and on the active axes. A narrative counts if the Futures
// page wrote one (scenario_narratives) or, for older projects, the retired Narrative page did
// (scenarios.narrative).
import type { createClient } from "@/lib/supabase/server";

type Supabase = ReturnType<typeof createClient>;

export interface FuturesProgress {
  scenarios: number;
  plausible: number;
  withNarrative: number;
}

export async function getFuturesProgress(supabase: Supabase, projectId: string): Promise<FuturesProgress> {
  const [{ data: scenarios, error: scenariosError }, { data: activeAxes, error: axesError }] = await Promise.all([
    supabase.from("scenarios").select("id, axes_id, plausible, narrative").eq("project_id", projectId).eq("is_archived", false),
    supabase.from("axes").select("id").eq("project_id", projectId).eq("is_active", true),
  ]);
  if (scenariosError) throw scenariosError;
  if (axesError) throw axesError;

  const active = new Set((activeAxes ?? []).map((a) => a.id));
  const current = scenarios.filter((s) => !s.axes_id || active.has(s.axes_id));
  if (current.length === 0) return { scenarios: 0, plausible: 0, withNarrative: 0 };

  const { data: narratives, error: narrativesError } = await supabase
    .from("scenario_narratives")
    .select("scenario_id")
    .in(
      "scenario_id",
      current.map((s) => s.id)
    );
  if (narrativesError) throw narrativesError;
  const hasFuturesNarrative = new Set((narratives ?? []).map((n) => n.scenario_id));

  return {
    scenarios: current.length,
    plausible: current.filter((s) => s.plausible).length,
    withNarrative: current.filter((s) => s.narrative != null || hasFuturesNarrative.has(s.id)).length,
  };
}
