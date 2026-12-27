// How the team's desirability ratings (Futures page, scenario_ratings) relate to the target
// future (Strategy page, strategy_targets). The target stays a deliberate choice; this only
// works out what to suggest, or what to point out, from the ratings.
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

/** The Futures page's own word for a rating, e.g. "Ideal" for 5. */
export function desirabilityLabel(score: number | null | undefined): string {
  if (score == null) return "Not rated";
  return DESIR.find((d) => d[0] === score)?.[1] ?? `${score}/5`;
}
