// How the team's desirability ratings (Futures page, scenario_ratings) relate to the target
// future (strategy_targets).
//
// resolveTarget (2026-12-27): the target follows the ratings. The highest-rated future is the
// target unless someone picked one on purpose AFTER the latest rating; that pick sticks until a
// rating changes again. A tie for the highest rating asks the team to choose. suggestTarget then
// works out what to point out next to it.
import { DESIR } from "@/lib/scenarios/backcast";

export type TargetSuggestion =
  // No future is rated yet, or the target is already one of the top-rated futures.
  | { kind: "none" }
  // No target chosen, and exactly one future is rated highest.
  | { kind: "suggest"; scenarioId: string; score: number }
  // No target chosen, and several futures share the highest rating.
  | { kind: "tie"; scenarioIds: string[]; score: number }
  // A target is chosen, but other futures are rated higher (or the target isn't rated).
  | { kind: "mismatch"; topIds: string[]; topScore: number; targetScore: number | null };

export function suggestTarget(scenarioIds: string[], desirability: Record<string, number | null>, targetId: string | null): TargetSuggestion {
  const rated = scenarioIds.filter((id) => desirability[id] != null);
  if (rated.length === 0) return { kind: "none" };
  const topScore = Math.max(...rated.map((id) => desirability[id] as number));
  const topIds = rated.filter((id) => desirability[id] === topScore);

  if (!targetId) {
    return topIds.length === 1 ? { kind: "suggest", scenarioId: topIds[0], score: topScore } : { kind: "tie", scenarioIds: topIds, score: topScore };
  }
  const targetScore = desirability[targetId] ?? null;
  if (targetScore === topScore) return { kind: "none" };
  return { kind: "mismatch", topIds, topScore, targetScore };
}

export type TargetSource = "ratings" | "chosen" | "none";

export function resolveTarget(input: {
  scenarioIds: string[];
  desirability: Record<string, number | null>;
  // When the most recent rating among these futures was made.
  lastRatedAt: string | null;
  // The saved pick (strategy_targets), if any.
  chosen: { scenarioId: string; chosenAt: string | null } | null;
}): { scenarioId: string | null; source: TargetSource } {
  const { scenarioIds, desirability, lastRatedAt } = input;
  // A pick of a future that's since been archived doesn't count.
  const chosen = input.chosen && scenarioIds.includes(input.chosen.scenarioId) ? input.chosen : null;
  const rated = scenarioIds.filter((id) => desirability[id] != null);

  if (rated.length === 0) return chosen ? { scenarioId: chosen.scenarioId, source: "chosen" } : { scenarioId: null, source: "none" };
  // Picked on purpose after the latest rating: it sticks. (Compared as times, not strings:
  // Postgres trims trailing zeros off fractional seconds.)
  if (chosen && (!lastRatedAt || (chosen.chosenAt != null && Date.parse(chosen.chosenAt) >= Date.parse(lastRatedAt)))) {
    return { scenarioId: chosen.scenarioId, source: "chosen" };
  }
  const topScore = Math.max(...rated.map((id) => desirability[id] as number));
  const topIds = rated.filter((id) => desirability[id] === topScore);
  if (topIds.length === 1) return { scenarioId: topIds[0], source: "ratings" };
  // A tie: keep an earlier pick only if it is one of the tied futures; otherwise ask.
  if (chosen && topIds.includes(chosen.scenarioId)) return { scenarioId: chosen.scenarioId, source: "chosen" };
  return { scenarioId: null, source: "none" };
}

/** The most recent rating time among these futures (ratings of archived futures don't count). */
export function latestRatedAt(ratings: { scenario_id: string; rated_at: string | null }[], scenarioIds: string[]): string | null {
  const live = new Set(scenarioIds);
  let latest: string | null = null;
  for (const r of ratings) {
    if (!r.rated_at || !live.has(r.scenario_id)) continue;
    if (!latest || Date.parse(r.rated_at) > Date.parse(latest)) latest = r.rated_at;
  }
  return latest;
}

/** The Futures page's own word for a rating, e.g. "Ideal" for 5. */
export function desirabilityLabel(score: number | null | undefined): string {
  if (score == null) return "Not rated";
  return DESIR.find((d) => d[0] === score)?.[1] ?? `${score}/5`;
}
