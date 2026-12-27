// Which of the target futures a page is showing. With a tie in the ratings there are several
// targets (DecisionsData.targetScenarioIds); a page keeps one in focus (TargetSwitcher) and reads
// everything target-specific (route, health, levers) through this view.
import type { DecisionsData } from "@/lib/actions/decisions";

export function focusTarget(data: DecisionsData, focusId: string | null): DecisionsData {
  const focus = focusId && data.targetScenarioIds.includes(focusId) ? focusId : data.targetScenarioId;
  if (focus === data.targetScenarioId) return data;
  return { ...data, targetScenarioId: focus, route: focus ? (data.routeByScenario[focus] ?? []) : [] };
}
