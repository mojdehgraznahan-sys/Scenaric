import { describe, expect, it } from "vitest";
import { chainStartYear } from "./backcast";

describe("chainStartYear", () => {
  it("is this year for a chain whose steps all come later", () => {
    expect(chainStartYear(2027, [{ year: 2028 }, { year: 2030 }])).toBe(2027);
    expect(chainStartYear(2027, [])).toBe(2027);
  });
  it("moves back so a step dated this year (or earlier) still has a column", () => {
    // A chain written in 2026, seen in 2027: its 2027 steps must not be dropped.
    expect(chainStartYear(2027, [{ year: 2027 }, { year: 2028 }])).toBe(2026);
    expect(chainStartYear(2027, [{ year: 2026 }, { year: 2028 }])).toBe(2025);
  });
});
