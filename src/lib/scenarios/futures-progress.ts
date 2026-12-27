// How far a project's Futures step has got: the same rule as compute_step_status()'s 'futures'
// (0071_futures_step_rated_and_chained.sql), for the code paths that need the numbers rather
// than just done/not done: Home's next step (actions/home.ts, next-step.ts), the Ask AI
// "what's next" task (dashboard-recommendations.ts) and strict-mode strategy generation
// (ai-strategy.ts).
//
// Current futures = not archived and on the active axes. Done when there are 4, all 4 written
// (a Futures postcard, a Futures narrative, or the retired Narrative page's text), all 4 rated,
// and at least one has a chain walked back on the Storyline.
import type { createClient } from "@/lib/supabase/server";

type Supabase = ReturnType<typeof createClient>;

export interface FuturesProgress {
  scenarios: number;
  written: number;
  rated: number;
  chained: number;
  /** Same as `written`; kept for older callers. */
  withNarrative: number;
}

export async function getFuturesProgress(supabase: Supabase, projectId: string): Promise<FuturesProgress> {
  const [{ data: scenarios, error: scenariosError }, { data: activeAxes, error: axesError }] = await Promise.all([
    supabase.from("scenarios").select("id, axes_id, narrative").eq("project_id", projectId).eq("is_archived", false),
    supabase.from("axes").select("id").eq("project_id", projectId).eq("is_active", true),
  ]);
  if (scenariosError) throw scenariosError;
  if (axesError) throw axesError;

  const active = new Set((activeAxes ?? []).map((a) => a.id));
  const current = scenarios.filter((s) => !s.axes_id || active.has(s.axes_id));
  if (current.length === 0) return { scenarios: 0, written: 0, rated: 0, chained: 0, withNarrative: 0 };
  const ids = current.map((s) => s.id);

  const [narratives, postcards, ratings, chains] = await Promise.all([
    supabase.from("scenario_narratives").select("scenario_id").in("scenario_id", ids),
    supabase.from("scenario_postcards").select("scenario_id").in("scenario_id", ids),
    supabase.from("scenario_ratings").select("scenario_id").in("scenario_id", ids).not("desirability", "is", null),
    supabase.from("chain_events").select("scenario_id").in("scenario_id", ids),
  ]);
  for (const r of [narratives, postcards, ratings, chains]) if (r.error) throw r.error;
  const has = (rows: { scenario_id: string }[] | null) => new Set((rows ?? []).map((r) => r.scenario_id));
  const withNarrative = has(narratives.data);
  const withPostcard = has(postcards.data);
  const written = current.filter((s) => s.narrative != null || withNarrative.has(s.id) || withPostcard.has(s.id)).length;

  return {
    scenarios: current.length,
    written,
    rated: has(ratings.data).size,
    chained: has(chains.data).size,
    withNarrative: written,
  };
}
