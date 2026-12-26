"use server";

// POST /projects/:id/dashboard/recommendations — replaces the Home dashboard's two hardcoded
// "Recommended next"/"Monitor" cards (page-dashboard.tsx) with real, grounded copy. Candidate
// SELECTION stays deterministic (same "code picks the real target, AI only narrates" discipline
// as ai-strategy-recommendation.ts's primary/pairing selection and ai-monitoring-tasks.ts's
// scenario ranking) — the model only judges whether a candidate is worth_surfacing and writes
// its one-sentence, number-citing rationale. This keeps every route/CTA 100% real, never a
// hallucinated link.
//
// getNextGate/getMonitorCandidate are also reused verbatim by ai-home-tasks.ts's next_steps and
// explain_progress Ask AI tasks — one computation, two presentations (compact card vs.
// conversational paragraph) — so the "what's next" reasoning never drifts between the two
// surfaces.
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { runStructured } from "@/lib/ai/client";
import { PERSONA_STRATEGIC_ADVISOR } from "@/lib/ai/personas";
import { getProjectDashboard } from "./dashboard";
import { firstOpenStep, type StepId, type StepStatus } from "@/lib/step-tracker";

export interface NextGate {
  /** The first step (step-tracker.ts's STEPS) that isn't done yet. */
  step: StepId;
  label: string;
  route: string;
  current: number | null;
  required: number | null;
}

// Queries only the table behind the first open step, not all of them — cheap, and mirrors
// this codebase's existing habit of re-deriving real counts in TS. Each count uses the same
// condition as compute_step_status() (0062_step_status_per_step.sql), so the card and the
// Ask AI answer never disagree with the Home tracker.
export async function getNextGate(projectId: string, status: StepStatus): Promise<NextGate | null> {
  const open = firstOpenStep(status);
  if (!open) return null; // every step is done
  const supabase = createClient();
  const gate = (current: number, required: number): NextGate => ({ step: open.id, label: open.label, route: open.route, current, required });

  switch (open.id) {
    case "focal_question": {
      // The effective focal question: refined_focal_question if set, else the typed one.
      const { data, error } = await supabase.from("projects").select("focal_question, refined_focal_question").eq("id", projectId).single();
      if (error) throw error;
      return gate(data.refined_focal_question?.trim() || data.focal_question?.trim() ? 1 : 0, 1);
    }
    case "knowledge": {
      const { count, error } = await supabase.from("insights").select("id", { count: "exact", head: true }).eq("project_id", projectId);
      if (error) throw error;
      return gate(count ?? 0, 1);
    }
    case "signals": {
      const { count, error } = await supabase.from("signals").select("id", { count: "exact", head: true }).eq("project_id", projectId);
      if (error) throw error;
      return gate(count ?? 0, 4);
    }
    case "matrix": {
      const { data, error } = await supabase
        .from("axes")
        .select("id")
        .eq("project_id", projectId)
        .in("independence_state", ["independent", "correlated"])
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return gate(data ? 1 : 0, 1);
    }
    case "futures": {
      // Two conditions: 4 plausible scenarios, then a narrative on all 4. Report whichever is short.
      const [plausible, narratives] = await Promise.all([
        supabase.from("scenarios").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("plausible", true),
        supabase.from("scenarios").select("id", { count: "exact", head: true }).eq("project_id", projectId).not("narrative", "is", null),
      ]);
      if (plausible.error) throw plausible.error;
      if (narratives.error) throw narratives.error;
      return (plausible.count ?? 0) < 4 ? gate(plausible.count ?? 0, 4) : gate(narratives.count ?? 0, 4);
    }
    case "monitoring": {
      // Distinct events with at least one event_scenario_links row for the project.
      const { data, error } = await supabase.from("event_scenario_links").select("event_id").eq("project_id", projectId);
      if (error) throw error;
      return gate(new Set(data.map((l) => l.event_id)).size, 12);
    }
    case "strategy": {
      const { count, error } = await supabase.from("strategic_options").select("id", { count: "exact", head: true }).eq("project_id", projectId);
      if (error) throw error;
      return gate(count ?? 0, 3);
    }
  }
}

export interface MonitorCandidate {
  kind: "alerts" | "no_events_yet" | "all_quiet";
  eventsTotal: number;
  pendingAlerts: number;
}

// Takes eventsTotal from getProjectDashboard's already-fetched KPI (kpis.trackedEvents.value)
// rather than re-querying it, but runs its own small count query for the alert-specific number
// — cheaper and more robust than re-deriving it by parsing kpis.trackedEvents.sub's display
// string. "Alert" analog is a pending action_card (raised when a tracked event's likelihood
// crosses a threshold), not a per-event status the way indicators.status used to be.
export async function getMonitorCandidate(projectId: string, eventsTotal: number): Promise<MonitorCandidate> {
  if (eventsTotal === 0) return { kind: "no_events_yet", eventsTotal, pendingAlerts: 0 };

  const supabase = createClient();
  const { count, error } = await supabase
    .from("action_cards")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId)
    .eq("status", "pending");
  if (error) throw error;
  const pendingAlerts = count ?? 0;

  if (pendingAlerts > 0) return { kind: "alerts", eventsTotal, pendingAlerts };
  return { kind: "all_quiet", eventsTotal, pendingAlerts };
}

const RecommendationsSchema = z.object({
  actions: z
    .array(
      z.object({
        slot: z.enum(["next_step", "monitor"]),
        worth_surfacing: z.boolean(),
        rationale: z.string(),
      })
    )
    .max(2),
});

const RECOMMENDATIONS_TASK_PROMPT = `${PERSONA_STRATEGIC_ADVISOR}

Task: Write a one-sentence rationale for each candidate
action below, to display on the Home dashboard — deterministic classification/narration, not
creative brainstorming. The candidates themselves are already decided by the app; you are not
choosing what the actions ARE, only whether each is worth surfacing right now and why.

Input: { focal_question: string,
         next_step: { label: string, current: number | null, required: number | null } | null
           /* null means the whole methodology is already complete */,
         monitor: { kind: "alerts"|"no_events_yet"|"all_quiet",
           events_total: number, pending_alerts: number } }

Rules:
- For each candidate given (next_step if non-null, monitor always), output exactly one action
  with slot set to "next_step" or "monitor" respectively — never invent a third slot.
- rationale MUST cite the real number(s) given (e.g. "2 of the 4 signals needed") — never
  filler text like "this is important" with no number attached, when a number was given.
- worth_surfacing: true unless the candidate is genuinely redundant or empty of content right
  now (e.g. "all_quiet" with 0 total events isn't really "quiet" — set false and skip it rather
  than writing a hollow reassurance).
- Keep each rationale to one sentence.

Output schema:
{ actions: [{ slot: "next_step"|"monitor", worth_surfacing: boolean, rationale: string }] }`;

export interface RecommendationAction {
  slot: "next_step" | "monitor";
  title: string;
  ctaLabel: string;
  route: string;
  rationale: string;
}

function nextStepCandidateCopy(gate: NextGate | null): { title: string; ctaLabel: string; route: string } {
  if (!gate) return { title: "Review your strategic options", ctaLabel: "Open strategy", route: "/strategy" };
  return { title: `Continue to ${gate.label}`, ctaLabel: `Open ${gate.label.toLowerCase()}`, route: gate.route };
}

function monitorCandidateCopy(candidate: MonitorCandidate): { title: string; ctaLabel: string; route: string } {
  if (candidate.kind === "alerts") return { title: `Review ${candidate.pendingAlerts} pending alert(s)`, ctaLabel: "Open monitoring", route: "/monitoring" };
  if (candidate.kind === "all_quiet") return { title: `All ${candidate.eventsTotal} tracked events quiet`, ctaLabel: "Open monitoring", route: "/monitoring" };
  return { title: "Start monitoring events", ctaLabel: "Open monitoring", route: "/monitoring" };
}

export async function getDashboardRecommendations(projectId: string): Promise<{ actions: RecommendationAction[] }> {
  const supabase = createClient();

  const [{ data: project, error: projectError }, dashboard] = await Promise.all([
    supabase.from("projects").select("focal_question, refined_focal_question").eq("id", projectId).single(),
    getProjectDashboard(projectId),
  ]);
  if (projectError) throw projectError;
  const focalQuestion = project.refined_focal_question ?? project.focal_question;

  const [nextGate, monitor] = await Promise.all([
    getNextGate(projectId, dashboard.steps),
    getMonitorCandidate(projectId, dashboard.kpis.trackedEvents.value),
  ]);

  const output = await runStructured({
    step: "home.recommendation",
    projectId,
    taskPrompt: RECOMMENDATIONS_TASK_PROMPT,
    input: {
      focal_question: focalQuestion,
      next_step: nextGate ? { label: nextGate.label, current: nextGate.current, required: nextGate.required } : null,
      monitor: { kind: monitor.kind, events_total: monitor.eventsTotal, pending_alerts: monitor.pendingAlerts },
    },
    schema: RecommendationsSchema,
    effort: "low",
    thinking: false,
    // No "regenerate" button exists for this card — the input already captures everything
    // that should change the recommendation (focal question, next-step gate, monitor alert
    // counts), so an unchanged input means an unchanged recommendation is correct, not stale.
    // Was previously an unconditional model call on every single Home page view.
    cache: true,
  });

  const actions: RecommendationAction[] = [];
  for (const a of output.actions) {
    if (!a.worth_surfacing) continue;
    if (a.slot === "next_step") {
      actions.push({ slot: "next_step", ...nextStepCandidateCopy(nextGate), rationale: a.rationale });
    } else {
      actions.push({ slot: "monitor", ...monitorCandidateCopy(monitor), rationale: a.rationale });
    }
  }

  return { actions };
}
