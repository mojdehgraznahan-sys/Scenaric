import { describe, expect, it } from "vitest";
import { examplesFor } from "./examples";
import { ANSWER_KEYS, INDUSTRIES } from "@/lib/onboarding/config";

describe("examplesFor", () => {
  it("every industry has a complete example set, with a hint for every question", () => {
    for (const industry of INDUSTRIES) {
      const ex = examplesFor(industry);
      expect(ex.projectName, industry).toBeTruthy();
      expect(ex.force.title && ex.force.poleA && ex.force.poleB && ex.event, industry).toBeTruthy();
      for (const key of ANSWER_KEYS) expect(ex.hints[key], `${industry}: ${key}`).toBeTruthy();
    }
  });
  it("each named industry gets its own examples; Other and no industry get the neutral set", () => {
    const named = INDUSTRIES.filter((i) => i !== "Other").map((i) => examplesFor(i).projectName);
    expect(new Set(named).size).toBe(named.length);
    expect(examplesFor("Other")).toBe(examplesFor(null));
    expect(examplesFor("Something new")).toBe(examplesFor(undefined));
  });
});
