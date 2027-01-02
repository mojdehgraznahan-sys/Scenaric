// The methodology steps: one list shared by the left nav (side-nav.tsx), the top bar, the Home
// Setup view's tracker (page-dashboard.tsx), the Projects and Admin progress bars, and the
// server-side "what's next" logic (dashboard-recommendations.ts, ai-home-tasks.ts). Step names
// are the nav's page names, so the tracker and the nav always say the same thing.
//
// Whether each step is done comes from compute_step_status() (supabase/migrations/
// 0062_step_status_per_step.sql), keyed by the same ids as below; compute_steps_complete() is
// the number of them that are done. Storyline is a nav page but not a step.
//
// Plain constants only, no "use client"/"use server" — safe to import from either side.

export type StepId = "focal_question" | "knowledge" | "signals" | "matrix" | "futures" | "monitoring" | "strategy";

/** The left nav's groups. Step 1, Setup, is its own page (/setup: the project's basics, story and
 *  focal question, the same content as Settings › Project). */
export type StepGroup = "setup" | "inputs" | "bridge" | "scenarios" | "decisions";

export interface Step {
  id: StepId;
  label: string;
  route: string;
  group: StepGroup;
}

export const STEPS: readonly Step[] = [
  // Still keyed focal_question (compute_step_status): the step is done once the project has one.
  { id: "focal_question", label: "Setup", route: "/setup", group: "setup" },
  { id: "knowledge", label: "Knowledge Base", route: "/knowledge", group: "inputs" },
  { id: "signals", label: "Signals", route: "/signals", group: "inputs" },
  { id: "matrix", label: "Matrix", route: "/matrix", group: "bridge" },
  { id: "futures", label: "Futures", route: "/futures", group: "scenarios" },
  { id: "monitoring", label: "Monitoring", route: "/monitoring", group: "decisions" },
  { id: "strategy", label: "Strategy", route: "/strategy", group: "decisions" },
];

export const TOTAL_STEPS = STEPS.length;

/** A step's place in the list, from 1. Every "step N of 7" in the app comes from here. */
export function stepNumber(id: StepId): number {
  return STEPS.findIndex((s) => s.id === id) + 1;
}

/** "Step 3 of 7 · Signals": the one way a step is named with its number (beta feedback 2027-01-01). */
export function stepHeading(id: StepId): string {
  return `Step ${stepNumber(id)} of ${TOTAL_STEPS} · ${stepLabel(id)}`;
}

/** Headings, as the left nav shows them. */
export const STEP_GROUP_LABELS: Record<StepGroup, string | null> = {
  setup: "SETUP",
  inputs: "INPUTS",
  bridge: null,
  scenarios: "SCENARIOS",
  decisions: "DECISIONS",
};

export type StepStatus = Record<StepId, boolean>;

export function stepLabel(id: StepId): string {
  return STEPS.find((s) => s.id === id)!.label;
}

/** Reads compute_step_status()'s jsonb; anything missing counts as not done. */
export function toStepStatus(raw: unknown): StepStatus {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(STEPS.map((s) => [s.id, r[s.id] === true])) as StepStatus;
}

export function countDone(status: StepStatus): number {
  return STEPS.filter((s) => status[s.id]).length;
}

/** The first step that isn't done, or null when every step is. */
export function firstOpenStep(status: StepStatus): Step | null {
  return STEPS.find((s) => !status[s.id]) ?? null;
}

/* ─────────────── What each step page is for, and what has to happen first ─────────────── */
// One place for the "not ready yet" panels (StepNotReady) so every page explains itself the same
// way. Storyline is a page but not a step, so it's listed here too.
export type StepPageId = StepId | "storyline";

export interface StepNeed {
  text: string; // what has to happen first
  route: string; // the page where that happens
  button: string; // the button label that goes there
}

export const STEP_PAGE_COPY: Record<Exclude<StepPageId, "focal_question">, { title: string; does: string; needs: StepNeed | null }> = {
  knowledge: {
    title: "Knowledge Base",
    does: "Upload your own material. The AI pulls out insights that later suggest signals and events.",
    needs: null,
  },
  signals: {
    title: "Signals",
    does: "Collect the signals that could shape your future, and the events that pull each one either way.",
    needs: null,
  },
  matrix: {
    title: "Matrix",
    does: "Place each signal by how much it matters and how uncertain it is, then pick the two that shape your four futures.",
    needs: { text: "At least two signals with both ends named. You add those on Signals.", route: "/signals", button: "Go to Signals" },
  },
  futures: {
    title: "Futures",
    does: "Four futures built from your two axes, each written as a postcard from your target year. You rate how much you'd want each one.",
    needs: { text: "Your two axes, chosen on the Matrix. Pick them there and build your futures.", route: "/matrix", button: "Go to the Matrix" },
  },
  storyline: {
    title: "Storyline",
    does: "Walk back from each future to today: the chain of events that would have to happen for it to arrive.",
    needs: { text: "Your four futures. They're built from the two axes you choose on the Matrix.", route: "/matrix", button: "Go to the Matrix" },
  },
  strategy: {
    title: "Strategy",
    does: "Choose the future you're aiming for and plan the moves that make it more likely.",
    needs: { text: "Your four futures. They're built from the two axes you choose on the Matrix.", route: "/matrix", button: "Go to the Matrix" },
  },
  monitoring: {
    title: "Monitoring",
    does: "Tracks the events in each future's chain and shows which future the evidence is moving toward.",
    needs: { text: "Your four futures. They're built from the two axes you choose on the Matrix.", route: "/matrix", button: "Go to the Matrix" },
  },
};
