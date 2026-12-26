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

/** The left nav's groups. "setup" has no nav heading: its one step lives in Settings › Project. */
export type StepGroup = "setup" | "inputs" | "bridge" | "scenarios" | "decisions";

export interface Step {
  id: StepId;
  label: string;
  route: string;
  group: StepGroup;
}

export const STEPS: readonly Step[] = [
  { id: "focal_question", label: "Focal question", route: "/settings", group: "setup" },
  { id: "knowledge", label: "Knowledge Base", route: "/knowledge", group: "inputs" },
  { id: "signals", label: "Signals", route: "/signals", group: "inputs" },
  { id: "matrix", label: "Matrix", route: "/matrix", group: "bridge" },
  { id: "futures", label: "Futures", route: "/futures", group: "scenarios" },
  { id: "monitoring", label: "Monitoring", route: "/monitoring", group: "decisions" },
  { id: "strategy", label: "Strategy", route: "/strategy", group: "decisions" },
];

export const TOTAL_STEPS = STEPS.length;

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
