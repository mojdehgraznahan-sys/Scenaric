import { describe, expect, it } from "vitest";
import { chainLikelihood, chainPhase, chainPrecursor } from "./chain-monitoring";

describe("chainPhase", () => {
  it("spreads a chain from precursors (first) to realized (last)", () => {
    expect([0, 1, 2, 3, 4].map((i) => chainPhase(i, 5))).toEqual(["precursors", "catalysts", "first_order", "second_order", "realized"]);
  });
  it("handles short and long chains", () => {
    expect(chainPhase(0, 1)).toBe("realized");
    expect([chainPhase(0, 2), chainPhase(1, 2)]).toEqual(["precursors", "realized"]);
    expect(chainPhase(0, 9)).toBe("precursors");
    expect(chainPhase(8, 9)).toBe("realized");
    expect(chainPhase(4, 9)).toBe("first_order");
  });
});

describe("chainLikelihood", () => {
  it("maps the 1-5 rating to Low / Medium / High", () => {
    expect([1, 2, 3, 4, 5].map(chainLikelihood)).toEqual(["Low", "Low", "Medium", "High", "High"]);
    expect(chainLikelihood(null)).toBeNull();
  });
});

describe("chainPrecursor", () => {
  it("joins indicator and threshold into one early sign", () => {
    expect(chainPrecursor("Data-center permits filed in Arizona", "20+ per quarter")).toBe("Data-center permits filed in Arizona (watch for: 20+ per quarter)");
    expect(chainPrecursor("Permits filed", "")).toBe("Permits filed");
    expect(chainPrecursor(null, "  ")).toBeNull();
  });
});
