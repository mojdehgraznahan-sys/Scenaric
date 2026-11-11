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
