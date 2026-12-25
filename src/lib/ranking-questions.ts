// Matrix Phase 4 — the two ranking questions worded for one force (0059_ranking_questions.sql).
// Pure helpers shared by the drafting core, the store and the Matrix UI; vitest covers them.
//
// The questions themselves never change what they ask — Q1 is still "which of your choices would
// this change?" and Q2 still "which end is more likely by the horizon?" — only the wording, so
// the answers map to the same placement exactly as the generic v3 wording does.

export interface RankingQuestions {
  q1: string;
  q2: string;
  checkedTitle: string;
  checkedPoleA: string;
  checkedPoleB: string;
  checkedChoices: string[];
}

export const GENERIC_Q1 = "If this swung hard either way, which of these choices would you make differently?";
export const genericQ2 = (horizon: string | undefined): string =>
  `If you had to bet today, which front page is more likely over the next ${horizon}?`;

export const MAX_QUESTION_LENGTH = 160;

function sameSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const norm = (xs: string[]) => xs.map((x) => x.trim().toLowerCase()).sort();
  const [x, y] = [norm(a), norm(b)];
  return x.every((v, i) => v === y[i]);
}

/** True when the questions were drafted against wording or a choice list the force no longer has. */
export function isRankingQuestionsStale(
  row: Pick<RankingQuestions, "checkedTitle" | "checkedPoleA" | "checkedPoleB" | "checkedChoices">,
  title: string,
  poleA: string,
  poleB: string,
  activeChoiceTitles: string[]
): boolean {
  return row.checkedTitle !== title || row.checkedPoleA !== poleA || row.checkedPoleB !== poleB || !sameSet(row.checkedChoices, activeChoiceTitles);
}

/**
 * Null when the drafted pair is usable; otherwise why not. A rejected draft is never stored —
 * the Matrix keeps its generic wording, which is always correct, rather than show a bad question.
 */
export function rankingQuestionsProblem(q1: string, q2: string, poleA: string, poleB: string): string | null {
  for (const [label, q] of [
    ["Q1", q1],
    ["Q2", q2],
  ] as const) {
    const t = q.trim();
    if (t.length < 10) return `${label} is too short.`;
    if (t.length > MAX_QUESTION_LENGTH) return `${label} is longer than ${MAX_QUESTION_LENGTH} characters.`;
    if (!t.endsWith("?")) return `${label} must be a question ending in "?".`;
  }
  // Q2 asks the user to pick between the two ends, so both must be recognisably in it. Judged on
  // each end's DISTINCTIVE words — ones the other end doesn't share — so "grid" appearing once
  // can't stand in for both "Grid keeps pace" and "Grid becomes the bottleneck".
  const lower = q2.toLowerCase();
  const words = (pole: string) => new Set(pole.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
  const [wa, wb] = [words(poleA), words(poleB)];
  const mentions = (own: Set<string>, other: Set<string>) => {
    const distinctive = Array.from(own).filter((w) => !other.has(w));
    const pool = distinctive.length > 0 ? distinctive : Array.from(own);
    return pool.length === 0 || pool.some((w) => lower.includes(w));
  };
  if (!mentions(wa, wb) || !mentions(wb, wa)) return "Q2 must name both ends of the force.";
  return null;
}
