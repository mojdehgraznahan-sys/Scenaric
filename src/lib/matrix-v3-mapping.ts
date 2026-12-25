// Matrix v3 (design/matrix_v3_handoff/CLAUDE_CODE_MATRIX_V3_PROMPTS.md) — the answer → position
// mapping, verbatim from `Matrix Standalone v3.html`.
//
// These are the standalone's own helpers (mxImpactY, MX_BET_X, mxPlace2, mxBetFrom,
// mxPlausibleFromBet, mxImpactAnsFrom, mxCnt) under their original names, kept in a plain module
// rather than inline in MatrixV2.tsx for the same reason matrix-mapping.ts exists: they are pure
// functions shared by UI and tests, and vitest's include is scoped to src/lib. Their behaviour is
// unchanged — MatrixV2.tsx re-exports nothing and simply imports them.
//
// They are the client half of a mapping the server computes independently in place_force_v3
// (0054_matrix_v3_strategic_choices.sql), which is also enforced on every confirmed write by
// enforce_matrix_placement_mapping. The two MUST agree: matrix-v3-mapping.test.ts pins this side
// to the handoff's table, and a disagreement shows up as a rejected placement, not a wrong dot.
//
//   choices ticked → y:  0 → 76 · 1 → 40 · 2 → 30 · 3 → 20 · 4+ → 12
//   bet            → x:  1 or 5 → 16 (settled) · 2 or 4 → 60 · 3 → 86 (coin toss)

export const MX_BET_X: Record<number, number> = { 1: 16, 2: 60, 3: 86, 4: 60, 5: 16 };

export const mxImpactY = (n: number | null): number | null => (n == null ? null : n === 0 ? 76 : n === 1 ? 40 : n === 2 ? 30 : n === 3 ? 20 : 12);

export function mxPlace2(n: number, bet: number): { x: number; y: number } {
  return { y: mxImpactY(n)!, x: MX_BET_X[bet] };
}

// A legacy v2 placement has no bet of its own — its `plausible` answer says the same thing at
// lower resolution, so Question 2 opens pre-filled from it rather than blank.
export const mxBetFrom = (p?: { bet?: number | null; plausible?: "both" | "a" | "b" | null } | null): number | null =>
  p ? p.bet || (p.plausible === "a" ? 1 : p.plausible === "b" ? 5 : p.plausible === "both" ? 3 : null) : null;

export const mxPlausibleFromBet = (b: number): "a" | "b" | "both" => (b === 1 ? "a" : b === 5 ? "b" : "both");

export const mxImpactAnsFrom = (n: number): "no" | "somewhat" | "completely" => (n === 0 ? "no" : n <= 2 ? "somewhat" : "completely");

export const mxCnt = (n: number): string => (n === 1 ? "1 of your choices" : n + " of your choices");

// ─────────────────────── Quadrants ───────────────────────
// Same rule as matrix_placements_v.quadrant (0054) and MatrixV2.tsx's mxQuad: top half is
// high-impact (y < 50), right half is "can't call it" (x > 50). Server code should read the view's
// column; this is for client code that only has a placement's x/y in hand.
export type MxQuadrant = "critical" | "predetermined" | "monitor" | "background";

export function mxQuadrantOf(p: { x: number; y: number }): MxQuadrant {
  return p.y < 50 ? (p.x > 50 ? "critical" : "predetermined") : p.x > 50 ? "monitor" : "background";
}

export const MX_QUADRANT_LABELS: Record<MxQuadrant, string> = {
  critical: "Critical uncertainty",
  predetermined: "Predetermined",
  monitor: "Monitor",
  background: "Background",
};

// ─────────────────────── Choices at stake ───────────────────────
// For each strategic choice, the confirmed forces whose Question 1 answer ticked it — most
// exposed first. Shared by MXStakes (Matrix) and Strategy › Decisions so the two never disagree.
// Placements answered before v3 (choiceIds null) count for nothing: only the user can say which
// choices a force would change.
export function groupForcesByChoice<C extends { id: string }, F extends { id: string }>(
  choices: C[],
  forces: F[],
  placementBySignal: Record<string, { confirmed: boolean; choiceIds?: string[] | null } | undefined>
): { choice: C; forces: F[] }[] {
  return choices
    .map((choice) => ({
      choice,
      forces: forces.filter((f) => {
        const p = placementBySignal[f.id];
        return !!p && p.confirmed && (p.choiceIds ?? []).includes(choice.id);
      }),
    }))
    .sort((a, b) => b.forces.length - a.forces.length);
}
