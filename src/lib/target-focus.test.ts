import { describe, expect, it } from "vitest";
import { focusTarget } from "./target-focus";
import type { DecisionsData } from "@/lib/actions/decisions";

const route = (scenario_id: string) => [{ id: `m-${scenario_id}`, scenario_id }];
const data = {
  targetScenarioIds: ["a", "b"],
  targetScenarioId: "a",
  route: route("a"),
  routeByScenario: { a: route("a"), b: route("b") },
} as unknown as DecisionsData;

describe("focusTarget", () => {
  it("shows the first target by default", () => {
    expect(focusTarget(data, null)).toBe(data);
  });
  it("switches the target and its route to another tied target", () => {
    const v = focusTarget(data, "b");
    expect(v.targetScenarioId).toBe("b");
    expect(v.route).toEqual(route("b"));
  });
  it("ignores a future that isn't a target", () => {
    expect(focusTarget(data, "z").targetScenarioId).toBe("a");
  });
});
