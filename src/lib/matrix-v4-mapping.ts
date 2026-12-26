// Matrix v4: drag to place (design/matrix_v4_drag/PLAN.md). Pure helpers shared by the Matrix UI,
// Ask AI's "help me place it" walk-through and tests; vitest's include is scoped to src/lib.
//
// The client half of a mapping the database computes independently in place_force_drag and
// enforces on every confirmed dragged row in enforce_matrix_placement_mapping
// (0068_matrix_v4_drag.sql). The two MUST agree: matrix-v4-mapping.test.ts pins the boundaries,
// and a disagreement shows up as a rejected placement, not a wrong circle.
//
//   y (0 = top = changes your plans a lot):  y < 30 → completely · y < 50 → somewhat · else no
//   x (100 = right = could go either way):   x > 50 → plausible 'both'
//                                            x <= 50 → 'a' / 'b' / null ("not sure yet")
//
// Quadrants are unchanged from v2/v3 (mxQuadrantOf in matrix-v3-mapping.ts): top half is
// high-impact (y < 50), right half is "can't call it" (x > 50).
import { mxQuadrantOf, type MxQuadrant } from "./matrix-v3-mapping";
import type { ImpactAnswer, Plausible } from "./actions/matrix-v2";

export { mxQuadrantOf, type MxQuadrant };

/** Plain-language quadrant names for v4 (the v3 MX_QUADRANT_LABELS stay for legacy screens). */
export const MX4_QUADRANT_LABELS: Record<MxQuadrant, string> = {
  critical: "Shapes your futures",
  predetermined: "Plan around it",
  monitor: "Keep an eye on it",
  background: "Set aside",
};

export const clampPct = (v: number): number => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;

export function impactAnswerFromY(y: number): ImpactAnswer {
  return y < 30 ? "completely" : y < 50 ? "somewhat" : "no";
}

/**
 * What place_force_drag will store for `plausible`: right of centre always "could go either way";
 * left of centre keeps a settled end, and anything else ('both', or nothing yet) is "not sure yet".
 */
export function normalizePlausible(x: number, plausible: Plausible | null | undefined): Plausible | null {
  if (x > 50) return "both";
  return plausible === "a" || plausible === "b" ? plausible : null;
}

/** The row place_force_drag would return for this drop, for an optimistic update. */
export function dragPlacement(x: number, y: number, plausible: Plausible | null | undefined): { x: number; y: number; impactAnswer: ImpactAnswer; plausible: Plausible | null } {
  const cx = clampPct(x);
  const cy = clampPct(y);
  return { x: cx, y: cy, impactAnswer: impactAnswerFromY(cy), plausible: normalizePlausible(cx, plausible) };
}

/** True when a placed force sits in "Plan around it" without saying which way it goes. */
export function needsDirection(p: { x: number; y: number; confirmed: boolean; plausible: Plausible | null }): boolean {
  return p.confirmed && mxQuadrantOf(p) === "predetermined" && p.plausible !== "a" && p.plausible !== "b";
}

/**
 * The two forces to suggest as the scenario axes: confirmed, in "Shapes your futures", furthest
 * into that corner — scored (x − 50) + (50 − y), so "changes plans most AND most uncertain" wins.
 * Ties keep the caller's order. Fewer than two candidates → what there is.
 */
export function suggestAxes(placements: { signalId: string; x: number; y: number; confirmed: boolean }[]): string[] {
  return placements
    .filter((p) => p.confirmed && mxQuadrantOf(p) === "critical")
    .map((p, i) => ({ id: p.signalId, score: p.x - 50 + (50 - p.y), i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, 2)
    .map((c) => c.id);
}

// ─────────────── Ask AI's "help me place it": two plain questions → a starting position ───────────────

export type PlansAnswer = "a_lot" | "somewhat" | "hardly";
export type DirectionAnswer = "a" | "either" | "b";

const PLANS_Y: Record<PlansAnswer, number> = { a_lot: 20, somewhat: 40, hardly: 75 };

/** A sensible spot for the two answers; the user can drag it from there. */
export function fallbackPosition(plans: PlansAnswer, direction: DirectionAnswer): { x: number; y: number; plausible: Plausible | null } {
  const y = PLANS_Y[plans];
  return direction === "either" ? { x: 80, y, plausible: "both" } : { x: 20, y, plausible: direction };
}
