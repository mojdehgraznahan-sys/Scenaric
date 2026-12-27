import { describe, expect, it } from "vitest";
import { desirabilityLabel, suggestTarget } from "./target-suggestion";

const ids = ["a", "b", "c", "d"];

describe("suggestTarget", () => {
  it("suggests nothing when no future is rated", () => {
    expect(suggestTarget(ids, {}, null)).toEqual({ kind: "none" });
  });

  it("suggests the single top-rated future when no target is set", () => {
    expect(suggestTarget(ids, { a: 2, b: 5, c: 4, d: null }, null)).toEqual({ kind: "suggest", scenarioId: "b", score: 5 });
  });

  it("reports a tie when several futures share the top rating", () => {
    expect(suggestTarget(ids, { a: 5, b: 5, c: 1 }, null)).toEqual({ kind: "tie", scenarioIds: ["a", "b"], score: 5 });
  });

  it("is quiet when the target is among the top-rated futures", () => {
    expect(suggestTarget(ids, { a: 5, b: 5 }, "b")).toEqual({ kind: "none" });
  });

  it("flags a target rated lower than another future", () => {
    expect(suggestTarget(ids, { a: 3, b: 5 }, "a")).toEqual({ kind: "mismatch", topIds: ["b"], topScore: 5, targetScore: 3 });
  });

  it("flags an unrated target when others are rated", () => {
    expect(suggestTarget(ids, { b: 4 }, "a")).toEqual({ kind: "mismatch", topIds: ["b"], topScore: 4, targetScore: null });
  });

  it("ignores ratings for futures not on the board", () => {
    expect(suggestTarget(["a", "b"], { a: 3, z: 5 }, "a")).toEqual({ kind: "none" });
  });
});

describe("desirabilityLabel", () => {
  it("uses the Futures page wording", () => {
    expect(desirabilityLabel(5)).toBe("Ideal");
    expect(desirabilityLabel(1)).toBe("Must avoid");
    expect(desirabilityLabel(null)).toBe("Not rated");
  });
});
