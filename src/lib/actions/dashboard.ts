"use server";

// GET /projects/:id/dashboard — the Home dashboard's step status and KPIs, all server-computed.
// Step status comes from compute_step_status() (0062_step_status_per_step.sql), the same
// conditions compute_steps_complete() / list_projects_with_progress() count — no second
// gating implementation.
import { createClient } from "@/lib/supabase/server";
import { countDone, toStepStatus, type StepStatus } from "@/lib/step-tracker";

export interface DashboardKpi {
  value: number;
  sub: string;
}

export interface ProjectDashboard {
  /** Done/not done for each step in step-tracker.ts's STEPS (compute_step_status, 0062). */
  steps: StepStatus;
  stepsComplete: number;
  kpis: {
    signals: DashboardKpi; // forces (the signals table)
    // Every event the team added, inbox ones included (not the ones generated from future chains).
    events: DashboardKpi;
    scenarios: DashboardKpi;
    trackedEvents: DashboardKpi;
    strategicOptions: DashboardKpi;
  };
}

export async function getProjectDashboard(projectId: string): Promise<ProjectDashboard> {
  const supabase = createClient();

  const steps = await getProjectStepStatus(projectId);
  const stepsComplete = countDone(steps);

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [
    { data: signals, error: signalsError },
    { data: scenarios, error: scenariosError },
    { data: eventLinks, error: eventLinksError },
    { data: pendingActionCards, error: actionCardsError },
    { data: events, error: eventsError },
    { data: forceLinks, error: forceLinksError },
  ] = await Promise.all([
    supabase.from("signals").select("created_at").eq("project_id", projectId),
    supabase.from("scenarios").select("id").eq("project_id", projectId).eq("is_archived", false),
    supabase.from("event_scenario_links").select("event_id").eq("project_id", projectId),
    supabase.from("action_cards").select("id").eq("project_id", projectId).eq("status", "pending"),
    supabase.from("events").select("id").eq("project_id", projectId).neq("created_via", "chain"),
    supabase.from("event_signal_links").select("event_id").eq("project_id", projectId),
  ]);
  if (eventsError) throw eventsError;
  if (forceLinksError) throw forceLinksError;
  const linkedToForce = new Set(forceLinks.map((l) => l.event_id));
  const inboxCount = events.filter((e) => !linkedToForce.has(e.id)).length;
  // How many of the current futures still need a rating (Futures page).
  const { data: ratedRows } = scenarios && scenarios.length > 0
    ? await supabase.from("scenario_ratings").select("scenario_id").in("scenario_id", scenarios.map((s) => s.id)).not("desirability", "is", null)
    : { data: [] as { scenario_id: string }[] };
  const unrated = (scenarios?.length ?? 0) - new Set((ratedRows ?? []).map((r) => r.scenario_id)).size;
  if (signalsError) throw signalsError;
  if (scenariosError) throw scenariosError;
  if (eventLinksError) throw eventLinksError;
  if (actionCardsError) throw actionCardsError;

  const signalsThisWeek = signals.filter((s) => s.created_at >= sevenDaysAgo).length;
  const trackedEventCount = new Set(eventLinks.map((l) => l.event_id)).size;

  const { data: strategicOptions, error: strategicOptionsError } = await supabase
    .from("strategic_options")
    .select("id, is_primary")
    .eq("project_id", projectId);
  if (strategicOptionsError) throw strategicOptionsError;

  const primaryOption = strategicOptions.find((o) => o.is_primary);
  let robustCount = 0;
  if (primaryOption) {
    const { data: robustScores, error: robustScoresError } = await supabase
      .from("strategy_scenario_scores")
      .select("id")
      .eq("strategy_id", primaryOption.id)
      .eq("robust", true);
    if (robustScoresError) throw robustScoresError;
    robustCount = robustScores.length;
  }

  return {
    steps,
    stepsComplete,
    kpis: {
      signals: {
        value: signals.length,
        sub: signals.length > 0 ? `+${signalsThisWeek} this week` : "Add your first signal",
      },
      events: {
        value: events.length,
        sub: events.length === 0 ? "Add your first event" : inboxCount > 0 ? `${inboxCount} not tied to a signal yet` : "All tied to signals",
      },
      scenarios: {
        value: scenarios.length,
        sub: scenarios.length === 0 ? "Build them on the Matrix" : unrated > 0 ? `${unrated} to rate on Futures` : "All rated",
      },
      trackedEvents: {
        value: trackedEventCount,
        sub: trackedEventCount > 0 ? `${pendingActionCards.length} pending alert${pendingActionCards.length === 1 ? "" : "s"}` : "Not set up yet",
      },
      strategicOptions: {
        value: strategicOptions.length,
        sub: primaryOption && robustCount > 0 ? `${robustCount} robust across futures` : strategicOptions.length > 0 ? "Wind-tunnelling in progress" : "Not started",
      },
    },
  };
}

/** Done/not done for each methodology step (compute_step_status, 0062_step_status_per_step.sql). */
export async function getProjectStepStatus(projectId: string): Promise<StepStatus> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("compute_step_status", { p_project_id: projectId });
  if (error) throw error;
  return toStepStatus(data);
}
