import { describe, expect, it } from "vitest";
import { placeableForceCount, ratingStatus, trayHeading } from "./step-readiness";

describe("ratingStatus", () => {
  it("never says all rated when there are no futures", () => {
    expect(ratingStatus([])).toEqual({ kind: "no_futures" });
  });
  it("counts the unrated ones", () => {
    expect(ratingStatus([{ desirability: 4 }, { desirability: null }, { desirability: undefined }])).toEqual({ kind: "unrated", count: 2 });
  });
  it("all rated only when every future has a rating", () => {
    expect(ratingStatus([{ desirability: 1 }, { desirability: 5 }])).toEqual({ kind: "all_rated" });
  });
});

describe("placeableForceCount", () => {
  it("counts only forces with both ends named", () => {
    expect(placeableForceCount([{ poleA: "Open", poleB: "Closed" }, { poleA: "Open", poleB: " " }, { poleA: null, poleB: "x" }, {}])).toBe(1);
  });
});

describe("trayHeading", () => {
  it("says there are no forces instead of all placed", () => {
    expect(trayHeading(0, 0)).toBe("No signals yet");
  });
  it("lists what's left to place, or that all are placed", () => {
    expect(trayHeading(5, 2)).toBe("To place (2)");
    expect(trayHeading(5, 0)).toBe("All signals placed");
  });
});
