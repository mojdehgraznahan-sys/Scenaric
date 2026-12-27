// The target future comes from the team's desirability ratings on the Futures page
// (scenario_ratings), and nothing else (2026-12-27, beta feedback: "ratings always win").
// Every future sharing the highest rating is a target, so a tie gives more than one. With no
// ratings there is no target. There is no manual pick: to change the target, change a rating.
//
// (strategy_targets, the old click-to-pick table, is no longer read or written.)
import { DESIR } from "@/lib/scenarios/backcast";

/** The target futures: every future with the highest rating, in the order given. Empty if none is rated. */
export function topRatedFutures(scenarioIds: string[], desirability: Record<string, number | null | undefined>): string[] {
  const rated = scenarioIds.filter((id) => desirability[id] != null);
  if (rated.length === 0) return [];
  const top = Math.max(...rated.map((id) => desirability[id] as number));
  return rated.filter((id) => desirability[id] === top);
}

/** The Futures page's own word for a rating, e.g. "Ideal" for 5. */
export function desirabilityLabel(score: number | null | undefined): string {
  if (score == null) return "Not rated";
  return DESIR.find((d) => d[0] === score)?.[1] ?? `${score}/5`;
}
