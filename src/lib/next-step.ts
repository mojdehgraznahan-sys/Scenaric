// Home's one main action (2026-12-27, beta feedback "one main action based on real progress, with
// done when"). Picked by rules from the same step status the tracker shows (compute_step_status,
// 0071), never by AI. Each step's "done when" text says exactly what the tracker checks.
// Pure: the counts come from getHomeNextStep (actions/home.ts).
import { STEPS, firstOpenStep, type StepId, type StepStatus } from "@/lib/step-tracker";

/** What the first open step has so far (only the parts its rule counts). */
export type StepProgress =
  | { step: "focal_question" | "matrix" }
  | { step: "knowledge" | "signals" | "monitoring" | "strategy"; have: number }
  | { step: "futures"; futures: number; written: number; rated: number; chained: number };

// The thresholds compute_step_status uses.
export const STEP_MINIMUMS = { knowledge: 1, signals: 4, monitoring: 12, strategy: 3 } as const;

export interface NextAction {
  kind: "step" | "decision" | "quiet";
  title: string;
  doneWhen: string | null; // the rule, in words
  soFar: string | null; // what the project has toward it
  route: string;
  button: string;
  /** Which step this is, when kind is "step", so it can be shown with its number. */
  step?: StepId;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function nextAction(status: StepStatus, progress: StepProgress | null, topDecision: { title: string } | null): NextAction {
  const open = firstOpenStep(status);
  if (!open) {
    if (topDecision) {
      return { kind: "decision", title: `Decision waiting: ${topDecision.title}`, doneWhen: null, soFar: null, route: "/strategy", button: "Review in Strategy" };
    }
    return {
      kind: "quiet",
      title: "Nothing waiting. See what the evidence did this week.",
      doneWhen: null,
      soFar: null,
      route: "/monitoring",
      button: "Go to Monitoring",
    };
  }
  return { ...stepAction(open.id, progress && progress.step === open.id ? progress : null), step: open.id };
}

function stepAction(step: StepId, p: StepProgress | null): NextAction {
  const route = STEPS.find((s) => s.id === step)!.route;
  const have = p && "have" in p ? p.have : null;
  switch (step) {
    case "focal_question":
      return { kind: "step", title: "Write your focal question", doneWhen: "Done when your project has a focal question.", soFar: null, route, button: "Go to Setup" };
    case "knowledge":
      return {
        kind: "step",
        title: "Add your own material to the Knowledge Base",
        doneWhen: `Done when the Knowledge Base has at least ${STEP_MINIMUMS.knowledge} insight.`,
        soFar: have == null ? null : `You have ${plural(have, "insight")}.`,
        route,
        button: "Go to Knowledge Base",
      };
    case "signals":
      return {
        kind: "step",
        title: "Collect the signals that could shape your future",
        doneWhen: `Done when Signals has at least ${STEP_MINIMUMS.signals} signals.`,
        soFar: have == null ? null : `You have ${plural(have, "signal")}.`,
        route,
        button: "Go to Signals",
      };
    case "matrix":
      return {
        kind: "step",
        title: "Choose the two signals that shape your futures",
        doneWhen: "Done when you've picked two axes on the Matrix and built your four futures from them.",
        soFar: null,
        route,
        button: "Go to the Matrix",
      };
    case "futures": {
      const f = p && p.step === "futures" ? p : null;
      const doneWhen = "Done when all 4 futures are written and rated, and at least one is walked back on the Storyline.";
      const soFar = f ? `So far: ${f.written} of 4 written, ${f.rated} of 4 rated, ${plural(f.chained, "future")} walked back.` : null;
      // Point at whichever part is short, in the order the pages ask for it.
      if (f && f.futures < 4) return { kind: "step", title: "Build your four futures", doneWhen, soFar, route: "/matrix", button: "Go to the Matrix" };
      if (f && f.written === 4 && f.rated === 4 && f.chained === 0)
        return { kind: "step", title: "Walk back one future to today", doneWhen, soFar, route: "/storyline", button: "Go to Storyline" };
      if (f && f.written === 4) return { kind: "step", title: "Rate how much you'd want each future", doneWhen, soFar, route, button: "Go to Futures" };
      return { kind: "step", title: "Read and rate your four futures", doneWhen, soFar, route, button: "Go to Futures" };
    }
    case "monitoring":
      return {
        kind: "step",
        title: "Track the events that tell you which future is arriving",
        doneWhen: `Done when at least ${STEP_MINIMUMS.monitoring} events are tracked against your futures.`,
        soFar: have == null ? null : `You have ${plural(have, "event")} tracked.`,
        route,
        button: "Go to Monitoring",
      };
    case "strategy":
      return {
        kind: "step",
        title: "Draft your strategic options",
        doneWhen: `Done when you have at least ${STEP_MINIMUMS.strategy} strategic options.`,
        soFar: have == null ? null : `You have ${plural(have, "option")}.`,
        route,
        button: "Go to Strategy",
      };
  }
}

/* ─────────────────────────── "Since you were last here" ─────────────────────────── */

// A visit within this long of the last one is the same sitting: the panel keeps comparing against
// the visit before it, instead of going blank on every reload.
export const VISIT_GAP_MINUTES = 30;

/**
 * Given the stored visit row and now, what to compare against and what to store.
 * `since` is null on a first visit (nothing to compare with yet).
 */
export function visitWindow(
  row: { last_seen_at: string; previous_seen_at: string | null } | null,
  now: Date
): { since: string | null; store: { last_seen_at: string; previous_seen_at: string | null } } {
  const nowIso = now.toISOString();
  if (!row) return { since: null, store: { last_seen_at: nowIso, previous_seen_at: null } };
  const gapMinutes = (now.getTime() - Date.parse(row.last_seen_at)) / 60000;
  if (gapMinutes >= VISIT_GAP_MINUTES) return { since: row.last_seen_at, store: { last_seen_at: nowIso, previous_seen_at: row.last_seen_at } };
  return { since: row.previous_seen_at, store: { last_seen_at: nowIso, previous_seen_at: row.previous_seen_at } };
}
