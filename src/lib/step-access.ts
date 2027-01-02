// Which method steps are open yet (beta feedback 2027-01-01: "don't let users go to further steps
// if the setup is not complete; disable the next steps until their prerequisites are done").
//
// A step opens when what it needs is there. These rules are about what a step NEEDS, not about
// whether it's done (compute_step_status), and they run in order, so a step behind a locked one
// is locked too and names the earliest thing still missing:
//   Setup                                always open
//   Knowledge Base, Signals              setup is finished
//   Matrix                               at least 2 signals with both ends named
//   Futures                              the two axes are chosen on the Matrix
//   Storyline, Monitoring, Strategy      the four futures exist
// A step that's already done stays open whatever happens earlier, so nobody is ever locked out of
// work they've done (say, signals deleted after the futures were built).
//
// Pure: the server action (actions/step-access.ts) gathers the numbers; the nav, Home and the app
// shell read the result from the store.
import { STEP_PAGE_COPY, type StepNeed, type StepStatus } from "./step-tracker";

export type GatedPage = "knowledge" | "signals" | "matrix" | "futures" | "storyline" | "monitoring" | "strategy";
export const GATED_PAGES: readonly GatedPage[] = ["knowledge", "signals", "matrix", "futures", "storyline", "monitoring", "strategy"];

export function isGatedPage(page: string): page is GatedPage {
  return (GATED_PAGES as readonly string[]).includes(page);
}

export interface StepAccessInput {
  setupComplete: boolean;
  /** Where to finish setup: back into onboarding if it was left part-way, else /setup. */
  setupRoute: string;
  done: StepStatus;
  /** Signals with both ends named (step-readiness.ts's placeableForceCount). */
  placeableSignals: number;
  /** The two axes are chosen (an active axes row with both signals). */
  hasAxes: boolean;
  /** The project's futures that aren't archived. */
  futures: number;
}

export interface StepAccess {
  open: Record<GatedPage, boolean>;
  /** For a locked page: the earliest thing still missing, and where to do it. */
  need: Record<GatedPage, StepNeed | null>;
}

export function computeStepAccess(i: StepAccessInput): StepAccess {
  const setupNeed: StepNeed = {
    text: "Finish setting up your project: answer a few questions about your situation and agree your focal question.",
    route: i.setupRoute,
    button: "Finish setup",
  };
  const open = {} as Record<GatedPage, boolean>;
  const need = {} as Record<GatedPage, StepNeed | null>;

  // done: already done, so always open. before: the gate it sits behind. met: its own need.
  const gate = (page: GatedPage, done: boolean, before: GatedPage | null, met: boolean, own: StepNeed) => {
    if (done) {
      open[page] = true;
      need[page] = null;
    } else if (before && !open[before]) {
      open[page] = false;
      need[page] = need[before];
    } else if (!met) {
      open[page] = false;
      need[page] = own;
    } else {
      open[page] = true;
      need[page] = null;
    }
  };

  const copy = (page: keyof typeof STEP_PAGE_COPY) => STEP_PAGE_COPY[page].needs!;
  gate("knowledge", i.done.knowledge, null, i.setupComplete, setupNeed);
  gate("signals", i.done.signals, null, i.setupComplete, setupNeed);
  gate("matrix", i.done.matrix, "signals", i.placeableSignals >= 2, copy("matrix"));
  gate("futures", i.done.futures, "matrix", i.hasAxes, copy("futures"));
  gate("storyline", i.done.futures, "futures", i.futures >= 4, copy("storyline"));
  gate("monitoring", i.done.monitoring, "futures", i.futures >= 4, copy("monitoring"));
  gate("strategy", i.done.strategy, "futures", i.futures >= 4, copy("strategy"));
  return { open, need };
}
