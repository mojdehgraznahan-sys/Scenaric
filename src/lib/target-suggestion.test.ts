import { describe, expect, it } from "vitest";
import { desirabilityLabel, resolveTarget, suggestTarget } from "./target-suggestion";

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

describe("resolveTarget", () => {
  const desir = { a: 2, b: 5, c: 4, d: 1 };
  const rated = "2026-12-20T10:00:00.5+00:00";

  it("follows the highest rating when nothing was picked", () => {
    expect(resolveTarget({ scenarioIds: ids, desirability: desir, lastRatedAt: rated, chosen: null })).toEqual({ scenarioId: "b", source: "ratings" });
  });
  it("a pick made before the latest rating gives way to the ratings", () => {
    const chosen = { scenarioId: "d", chosenAt: "2026-12-19T09:00:00+00:00" };
    expect(resolveTarget({ scenarioIds: ids, desirability: desir, lastRatedAt: rated, chosen })).toEqual({ scenarioId: "b", source: "ratings" });
  });
  it("a pick made after the latest rating sticks, even if it is rated lower", () => {
    const chosen = { scenarioId: "d", chosenAt: "2026-12-21T09:00:00.123456+00:00" };
    expect(resolveTarget({ scenarioIds: ids, desirability: desir, lastRatedAt: rated, chosen })).toEqual({ scenarioId: "d", source: "chosen" });
  });
  it("compares times, not strings", () => {
    // 11:00 at +02:00 is 09:00 UTC, an hour BEFORE the rating, though it sorts after it as text.
    const chosen = { scenarioId: "d", chosenAt: "2026-12-20T11:00:00+02:00" };
    expect(resolveTarget({ scenarioIds: ids, desirability: desir, lastRatedAt: rated, chosen }).source).toBe("ratings");
  });
  it("a tie asks the team to choose, unless an earlier pick is one of the tied", () => {
    const tie = { a: 5, b: 5, c: 1, d: 1 };
    expect(resolveTarget({ scenarioIds: ids, desirability: tie, lastRatedAt: rated, chosen: null })).toEqual({ scenarioId: null, source: "none" });
    const old = { scenarioId: "a", chosenAt: "2026-12-01T00:00:00+00:00" };
    expect(resolveTarget({ scenarioIds: ids, desirability: tie, lastRatedAt: rated, chosen: old })).toEqual({ scenarioId: "a", source: "chosen" });
  });
  it("with no ratings, a pick is kept; a pick of an archived future is ignored", () => {
    expect(resolveTarget({ scenarioIds: ids, desirability: {}, lastRatedAt: null, chosen: { scenarioId: "c", chosenAt: null } })).toEqual({ scenarioId: "c", source: "chosen" });
    expect(resolveTarget({ scenarioIds: ids, desirability: desir, lastRatedAt: rated, chosen: { scenarioId: "gone", chosenAt: "2026-12-25T00:00:00+00:00" } })).toEqual({ scenarioId: "b", source: "ratings" });
  });
});
