import { describe, expect, it } from "vitest";
import { clampPct, dragPlacement, fallbackPosition, impactAnswerFromY, mxQuadrantOf, needsDirection, normalizePlausible, suggestAxes } from "./matrix-v4-mapping";

// The client half of place_force_drag / enforce_matrix_placement_mapping's drag branch
// (0068_matrix_v4_drag.sql). Every boundary here is a line in that SQL; if they drift apart, a
// placement is rejected by the trigger rather than landing in the wrong place.

describe("impactAnswerFromY", () => {
  it("matches the SQL boundaries: y < 30 completely, y < 50 somewhat, else no", () => {
    expect(impactAnswerFromY(0)).toBe("completely");
    expect(impactAnswerFromY(29.9)).toBe("completely");
    expect(impactAnswerFromY(30)).toBe("somewhat");
    expect(impactAnswerFromY(49.9)).toBe("somewhat");
    expect(impactAnswerFromY(50)).toBe("no");
    expect(impactAnswerFromY(100)).toBe("no");
  });
});

describe("normalizePlausible", () => {
  it("right of centre is always 'could go either way'", () => {
    expect(normalizePlausible(50.1, "a")).toBe("both");
    expect(normalizePlausible(80, null)).toBe("both");
  });
  it("left of centre keeps a settled end, and anything else is 'not sure yet'", () => {
    expect(normalizePlausible(50, "a")).toBe("a");
    expect(normalizePlausible(10, "b")).toBe("b");
    expect(normalizePlausible(10, "both")).toBeNull();
    expect(normalizePlausible(10, undefined)).toBeNull();
  });
});

describe("dragPlacement", () => {
  it("clamps to the grid, rounds to one decimal like the SQL, and derives the rest", () => {
    expect(dragPlacement(-5, 120, "a")).toEqual({ x: 0, y: 100, impactAnswer: "no", plausible: "a" });
    expect(dragPlacement(72.345, 18.26, null)).toEqual({ x: 72.3, y: 18.3, impactAnswer: "completely", plausible: "both" });
  });
  it("uses the clamped value for the boundary checks", () => {
    expect(clampPct(50.04)).toBe(50);
    expect(dragPlacement(50.04, 40, "a").plausible).toBe("a"); // 50.0 is left of centre
  });
});

describe("quadrants (unchanged from v3)", () => {
  it("top-right shapes the futures, top-left is planned around", () => {
    expect(mxQuadrantOf({ x: 51, y: 49 })).toBe("critical");
    expect(mxQuadrantOf({ x: 50, y: 49 })).toBe("predetermined");
    expect(mxQuadrantOf({ x: 51, y: 50 })).toBe("monitor");
    expect(mxQuadrantOf({ x: 50, y: 50 })).toBe("background");
  });
});

describe("needsDirection", () => {
  it("is true only for a confirmed 'Plan around it' force with no settled end", () => {
    expect(needsDirection({ x: 20, y: 20, confirmed: true, plausible: null })).toBe(true);
    expect(needsDirection({ x: 20, y: 20, confirmed: true, plausible: "a" })).toBe(false);
    expect(needsDirection({ x: 20, y: 20, confirmed: false, plausible: null })).toBe(false);
    expect(needsDirection({ x: 80, y: 20, confirmed: true, plausible: "both" })).toBe(false);
    expect(needsDirection({ x: 20, y: 80, confirmed: true, plausible: null })).toBe(false);
  });
});

describe("suggestAxes", () => {
  const p = (signalId: string, x: number, y: number, confirmed = true) => ({ signalId, x, y, confirmed });
  it("picks the two confirmed critical forces furthest into the corner", () => {
    expect(suggestAxes([p("near", 55, 45), p("far", 95, 5), p("mid", 80, 20), p("left", 10, 5), p("low", 95, 60)])).toEqual(["far", "mid"]);
  });
  it("ignores unconfirmed placements and returns what there is", () => {
    expect(suggestAxes([p("a", 90, 10, false), p("b", 70, 30)])).toEqual(["b"]);
    expect(suggestAxes([])).toEqual([]);
  });
  it("keeps the given order on a tie", () => {
    expect(suggestAxes([p("first", 70, 30), p("second", 60, 20)])).toEqual(["first", "second"]);
  });
});

describe("fallbackPosition (Ask AI walk-through)", () => {
  it("lands each answer pair in the quadrant it describes", () => {
    expect(mxQuadrantOf(fallbackPosition("a_lot", "either"))).toBe("critical");
    expect(mxQuadrantOf(fallbackPosition("somewhat", "a"))).toBe("predetermined");
    expect(mxQuadrantOf(fallbackPosition("hardly", "either"))).toBe("monitor");
    expect(mxQuadrantOf(fallbackPosition("hardly", "b"))).toBe("background");
  });
  it("carries the direction, and is already in the form place_force_drag stores", () => {
    for (const plans of ["a_lot", "somewhat", "hardly"] as const)
      for (const dir of ["a", "either", "b"] as const) {
        const f = fallbackPosition(plans, dir);
        expect(dragPlacement(f.x, f.y, f.plausible)).toEqual({ x: f.x, y: f.y, impactAnswer: impactAnswerFromY(f.y), plausible: f.plausible });
      }
    expect(fallbackPosition("a_lot", "b").plausible).toBe("b");
  });
});
