import { describe, expect, it } from "vitest";
import { desirabilityLabel, topRatedFutures } from "./target-suggestion";

const ids = ["a", "b", "c", "d"];

describe("topRatedFutures", () => {
  it("has no target when nothing is rated", () => {
    expect(topRatedFutures(ids, {})).toEqual([]);
  });
  it("the single highest-rated future is the target", () => {
    expect(topRatedFutures(ids, { a: 2, b: 5, c: 4, d: null })).toEqual(["b"]);
  });
  it("a tie gives several targets, in board order", () => {
    expect(topRatedFutures(ids, { d: 4, a: 4, b: 1 })).toEqual(["a", "d"]);
  });
  it("works with only some futures rated", () => {
    expect(topRatedFutures(ids, { c: 2 })).toEqual(["c"]);
  });
  it("ignores ratings for futures not on the board", () => {
    expect(topRatedFutures(["a", "b"], { a: 3, z: 5 })).toEqual(["a"]);
  });
});

describe("desirabilityLabel", () => {
  it("uses the Futures page wording", () => {
    expect(desirabilityLabel(5)).toBe("Ideal");
    expect(desirabilityLabel(1)).toBe("Must avoid");
    expect(desirabilityLabel(null)).toBe("Not rated");
  });
});
