import { describe, expect, it } from "vitest";
import { computeStepAccess, type StepAccessInput } from "./step-access";
import type { StepStatus } from "./step-tracker";

const none: StepStatus = { focal_question: false, knowledge: false, signals: false, matrix: false, futures: false, monitoring: false, strategy: false };
const input = (over: Partial<StepAccessInput> = {}): StepAccessInput => ({
  setupComplete: true,
  setupRoute: "/setup",
  done: none,
  placeableSignals: 0,
  hasAxes: false,
  futures: 0,
  ...over,
});

describe("computeStepAccess", () => {
  it("locks everything behind an unfinished setup, pointing back to it", () => {
    const a = computeStepAccess(input({ setupComplete: false, setupRoute: "/onboarding?project=p1" }));
    expect(Object.values(a.open).every((o) => !o)).toBe(true);
    expect(a.need.strategy).toMatchObject({ route: "/onboarding?project=p1", button: "Finish setup" });
  });

  it("opens Knowledge Base and Signals once setup is done, and the Matrix at two signals with ends", () => {
    expect(computeStepAccess(input({ placeableSignals: 1 })).open).toMatchObject({ knowledge: true, signals: true, matrix: false });
    expect(computeStepAccess(input({ placeableSignals: 2 })).open.matrix).toBe(true);
  });

  it("opens Futures with the axes, and the rest with four futures", () => {
    const axes = computeStepAccess(input({ placeableSignals: 3, hasAxes: true }));
    expect(axes.open).toMatchObject({ futures: true, storyline: false, monitoring: false, strategy: false });
    expect(axes.need.storyline?.route).toBe("/matrix");
    const built = computeStepAccess(input({ placeableSignals: 3, hasAxes: true, futures: 4 }));
    expect(built.open).toMatchObject({ storyline: true, monitoring: true, strategy: true });
  });

  it("names the earliest thing missing for a step further down", () => {
    const a = computeStepAccess(input({ placeableSignals: 0 }));
    expect(a.open.strategy).toBe(false);
    expect(a.need.strategy).toEqual(a.need.matrix);
    expect(a.need.matrix?.route).toBe("/signals");
  });

  it("never locks a step that's already done", () => {
    const a = computeStepAccess(input({ setupComplete: false, done: { ...none, matrix: true, futures: true } }));
    expect(a.open).toMatchObject({ knowledge: false, matrix: true, futures: true, storyline: true });
    expect(a.need.futures).toBeNull();
  });
});
