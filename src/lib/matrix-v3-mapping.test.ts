import { describe, expect, it } from "vitest";
import { MX_BET_X, groupForcesByChoice, mxBetFrom, mxCnt, mxImpactAnsFrom, mxImpactY, mxPlace2, mxPlausibleFromBet, mxQuadrantOf } from "./matrix-v3-mapping";

// design/matrix_v3_handoff/CLAUDE_CODE_MATRIX_V3_PROMPTS.md's own mapping table, and QA
// checklist items 2-3. The same mapping is implemented independently in SQL by place_force_v3
// and enforced on every confirmed write by enforce_matrix_placement_mapping
// (0054_matrix_v3_strategic_choices.sql) — if these two ever drift apart, a placement is
// rejected by the trigger rather than landing in the wrong place, so this test is the cheap
// side of that contract.

describe("mxImpactY — ticked choices to y", () => {
  it("maps the handoff's table exactly", () => {
    expect(mxImpactY(0)).toBe(76);
    expect(mxImpactY(1)).toBe(40);
    expect(mxImpactY(2)).toBe(30);
    expect(mxImpactY(3)).toBe(20);
    expect(mxImpactY(4)).toBe(12);
  });

  it("treats everything past 4 as 4+", () => {
    expect(mxImpactY(5)).toBe(12);
    expect(mxImpactY(12)).toBe(12);
  });

  it("is null when the question hasn't been answered", () => {
    expect(mxImpactY(null)).toBeNull();
  });

  it("puts every answered impact in the top half except 'none'", () => {
    // mxQuad's rule: y < 50 is high impact. 0 ticked must fall below it, everything else above.
    for (const n of [1, 2, 3, 4, 9]) expect(mxImpactY(n)!).toBeLessThan(50);
    expect(mxImpactY(0)!).toBeGreaterThan(50);
  });
});

describe("MX_BET_X — bet to x", () => {
  it("maps the handoff's table exactly", () => {
    expect(MX_BET_X[1]).toBe(16);
    expect(MX_BET_X[2]).toBe(60);
    expect(MX_BET_X[3]).toBe(86);
    expect(MX_BET_X[4]).toBe(60);
    expect(MX_BET_X[5]).toBe(16);
  });

  it("is symmetric: betting either way with equal confidence lands at the same x", () => {
    expect(MX_BET_X[1]).toBe(MX_BET_X[5]);
    expect(MX_BET_X[2]).toBe(MX_BET_X[4]);
  });

  it("counts only a sure bet as settled", () => {
    // mxQuad's rule: x > 50 is uncertain. Sure either way is the only settled answer.
    expect(MX_BET_X[1]).toBeLessThan(50);
    expect(MX_BET_X[5]).toBeLessThan(50);
    for (const bet of [2, 3, 4]) expect(MX_BET_X[bet]).toBeGreaterThan(50);
  });
});

describe("mxPlace2", () => {
  it("combines both answers into one position", () => {
    expect(mxPlace2(3, 3)).toEqual({ y: 20, x: 86 }); // changes 3 choices, coin toss -> critical
    expect(mxPlace2(0, 3)).toEqual({ y: 76, x: 86 }); // changes none, coin toss -> monitor
    expect(mxPlace2(0, 1)).toEqual({ y: 76, x: 16 }); // changes none, sure -> background
    expect(mxPlace2(2, 5)).toEqual({ y: 30, x: 16 }); // changes 2, sure -> predetermined
  });
});

describe("legacy field derivation", () => {
  it("derives impact_answer from the number of ticked choices", () => {
    expect(mxImpactAnsFrom(0)).toBe("no");
    expect(mxImpactAnsFrom(1)).toBe("somewhat");
    expect(mxImpactAnsFrom(2)).toBe("somewhat");
    expect(mxImpactAnsFrom(3)).toBe("completely");
    expect(mxImpactAnsFrom(6)).toBe("completely");
  });

  it("derives plausible from the bet", () => {
    expect(mxPlausibleFromBet(1)).toBe("a");
    expect(mxPlausibleFromBet(2)).toBe("both");
    expect(mxPlausibleFromBet(3)).toBe("both");
    expect(mxPlausibleFromBet(4)).toBe("both");
    expect(mxPlausibleFromBet(5)).toBe("b");
  });
});

describe("mxBetFrom — opening Question 2 for an older placement", () => {
  it("uses the stored bet when there is one", () => {
    expect(mxBetFrom({ bet: 4, plausible: "both" })).toBe(4);
  });

  it("falls back to the legacy plausible answer", () => {
    expect(mxBetFrom({ bet: null, plausible: "a" })).toBe(1);
    expect(mxBetFrom({ bet: null, plausible: "b" })).toBe(5);
    expect(mxBetFrom({ bet: null, plausible: "both" })).toBe(3);
  });

  it("round-trips through mxPlausibleFromBet for every legacy answer", () => {
    for (const plausible of ["a", "b", "both"] as const) {
      expect(mxPlausibleFromBet(mxBetFrom({ bet: null, plausible })!)).toBe(plausible);
    }
  });

  it("is null for a placement with neither", () => {
    expect(mxBetFrom({ bet: null, plausible: null })).toBeNull();
    expect(mxBetFrom(null)).toBeNull();
  });
});

describe("mxCnt — the verdict's choice count", () => {
  it("is singular for one choice only (QA item 3)", () => {
    expect(mxCnt(1)).toBe("1 of your choices");
    expect(mxCnt(2)).toBe("2 of your choices");
    expect(mxCnt(6)).toBe("6 of your choices");
  });
});

describe("mxQuadrantOf — mirrors matrix_placements_v.quadrant", () => {
  it("splits on y < 50 (high impact) and x > 50 (can't call it)", () => {
    expect(mxQuadrantOf({ x: 86, y: 12 })).toBe("critical");
    expect(mxQuadrantOf({ x: 16, y: 12 })).toBe("predetermined");
    expect(mxQuadrantOf({ x: 86, y: 76 })).toBe("monitor");
    expect(mxQuadrantOf({ x: 16, y: 76 })).toBe("background");
  });
  it("treats the exact midlines as low impact / callable, like the SQL", () => {
    expect(mxQuadrantOf({ x: 50, y: 50 })).toBe("background");
  });
});

describe("groupForcesByChoice", () => {
  const choices = [{ id: "c1" }, { id: "c2" }];
  const forces = [{ id: "f1" }, { id: "f2" }, { id: "f3" }];
  it("counts only confirmed placements that ticked the choice, most exposed first", () => {
    const rows = groupForcesByChoice(choices, forces, {
      f1: { confirmed: true, choiceIds: ["c2"] },
      f2: { confirmed: true, choiceIds: ["c1", "c2"] },
      f3: { confirmed: false, choiceIds: ["c1"] },
    });
    expect(rows.map((r) => [r.choice.id, r.forces.map((f) => f.id)])).toEqual([
      ["c2", ["f1", "f2"]],
      ["c1", ["f2"]],
    ]);
  });
  it("ignores pre-v3 placements with no choice answer", () => {
    const rows = groupForcesByChoice(choices, forces, { f1: { confirmed: true, choiceIds: null } });
    expect(rows.every((r) => r.forces.length === 0)).toBe(true);
  });
});
