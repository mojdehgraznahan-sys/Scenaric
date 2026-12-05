import { describe, expect, it } from "vitest";
import { forceShapeProblem, titleHasYear, titleNamesDirection } from "./force-shape";

// The examples are the ones FORCE_FRAMING_RULES (actions/force-writing-rules.ts) already uses as
// its good/bad pairs, plus the real case from the Matrix that prompted this gate.

describe("titleNamesDirection", () => {
  it("catches a title that has already picked a side", () => {
    expect(titleNamesDirection("AI adoption accelerates")).toBe(true);
    expect(titleNamesDirection("Dependence on China deepens")).toBe(true);
    expect(titleNamesDirection("Regional demand stalls")).toBe(true);
  });

  it("passes a title that names what varies", () => {
    expect(titleNamesDirection("Pace of enterprise AI adoption")).toBe(false);
    expect(titleNamesDirection("Volatility of regional currencies")).toBe(false);
    expect(titleNamesDirection("How evenly regional charging demand spreads")).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(titleNamesDirection("AI ADOPTION ACCELERATES")).toBe(true);
  });
});

describe("titleHasYear", () => {
  it("catches a dated occasion", () => {
    expect(titleHasYear("2027 trade deal")).toBe(true);
    expect(titleHasYear("EU battery rules land in 2030")).toBe(true);
  });

  it("leaves an ordinary title alone", () => {
    expect(titleHasYear("Pace of enterprise AI adoption")).toBe(false);
  });

  it("does not fire on a number that isn't a year", () => {
    expect(titleHasYear("Share of fleets over 150 vehicles")).toBe(false);
  });
});

describe("forceShapeProblem", () => {
  it("passes a well-formed force", () => {
    expect(forceShapeProblem("Pace of enterprise AI adoption", "Adoption stays in pilots", "Adoption reaches core operations")).toBeNull();
    expect(forceShapeProblem("US reliance on Chinese power electronics", "US supply diversifies", "Dependence on China deepens")).toBeNull();
  });

  it("judges the title before the poles", () => {
    // Both faults are present; the title one wins, because renaming the ends can't rescue a
    // title that has already chosen a side.
    expect(forceShapeProblem("AI adoption accelerates", "Low", "High")).toBe("direction");
  });

  it("catches the case from the Matrix that prompted this gate", () => {
    // The real row: a one-directional statement, so 0038's backfill left it with a placeholder
    // pole on one end and the title itself on the other.
    expect(forceShapeProblem("Regional charging demand highly uneven", "Doesn't happen", "Regional charging demand highly uneven")).toBe("weak_poles");
  });

  it("catches a dated title", () => {
    expect(forceShapeProblem("2027 trade deal", "Deal collapses", "Deal holds")).toBe("year");
  });

  it("catches poles that carry no information", () => {
    expect(forceShapeProblem("Pace of enterprise AI adoption", "Low", "High")).toBe("weak_poles");
    expect(forceShapeProblem("Pace of enterprise AI adoption", "Doesn't happen", "Adoption reaches core operations")).toBe("weak_poles");
    expect(forceShapeProblem("Pace of enterprise AI adoption", "Adoption spreads", "Adoption spreads")).toBe("weak_poles");
  });
});
