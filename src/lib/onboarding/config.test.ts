import { describe, expect, it } from "vitest";
import {
  countAnswered,
  fill,
  fillContext,
  focalFramings,
  horizonRange,
  horizonYears,
  isQuestionSetComplete,
  narrativeProblem,
  QUESTION_SETS,
  templateNarrative,
  TOTAL_QUESTIONS,
} from "./config";

const NOW = new Date("2026-06-01T00:00:00Z");

// A full set of answers, for the tests below.
const ANSWERS = {
  awake: "Committing to a growth plan the market won't support",
  decision: "Whether and how to enter the regional grid-storage market",
  owner: "The executive team, with board sign-off by Q2",
  uncert: "Whether markets stay open to foreign suppliers; how fast utilities buy storage; whether storage costs keep falling",
  o1: "Did the market stay open to foreign suppliers?",
  know: "Which markets will let us own our operations",
  given: "Storage demand keeps rising with renewables",
  actors: "National utilities, the investment ministry, our suppliers",
  good: "We're a top-3 storage supplier in the region",
  bad: "We built plants early, rules tightened, and we sold at a loss",
};

describe("horizons", () => {
  it("reads ranges like the prototype, with 10+ as 10–15", () => {
    expect(horizonRange("1-2 years")).toEqual([1, 2]);
    expect(horizonRange("5-10 years")).toEqual([5, 10]);
    expect(horizonRange("10+ years")).toEqual([10, 15]);
  });
  it("gives the last year and the span shown under the cards", () => {
    expect(horizonYears("5-10 years", NOW)).toEqual({ start: 2026, end: 2036, span: "2031–2036" });
  });
  it("fills {h} and {end} in question text", () => {
    const ctx = fillContext("5-10 years", NOW);
    expect(fill(QUESTION_SETS[1].title, ctx)).toBe("Looking out to 2036");
    expect(fill(QUESTION_SETS[1].questions[0].q, ctx)).toBe("Over the next 5–10 years, what are you most unsure about?");
  });
});

describe("question sets", () => {
  it("has the four sets and ten questions", () => {
    expect(QUESTION_SETS.map((s) => s.id)).toEqual(["awake", "unsure", "motion", "endings"]);
    expect(TOTAL_QUESTIONS).toBe(10);
  });
  it("requires 4+ characters on required answers only", () => {
    const first = QUESTION_SETS[0];
    expect(isQuestionSetComplete(first, { awake: "abcd", decision: "abcd" })).toBe(true);
    expect(isQuestionSetComplete(first, { awake: "abc", decision: "abcd" })).toBe(false);
  });
  it("counts answered questions", () => {
    expect(countAnswered(ANSWERS)).toBe(10);
    expect(countAnswered({ awake: "x", owner: "  " })).toBe(1);
  });
  it("never says chapter, book, oracle or the method's author in on-screen copy", () => {
    const copy = JSON.stringify(QUESTION_SETS).toLowerCase();
    for (const word of ["chapter", "book", "oracle", "schwartz"]) expect(copy).not.toContain(word);
  });
});

describe("focal framings and the template narrative", () => {
  it("frames the decision three ways, naming the owner and horizon", () => {
    const [first] = focalFramings(ANSWERS, "5-10 years");
    expect(first).toBe("How should the executive team decide whether and how to enter the regional grid-storage market over the next 5–10 years?");
  });
  it("writes a valid narrative from the answers alone", () => {
    const n = templateNarrative({ answers: ANSWERS, company: "Example Power", industry: "Energy & Utilities", horizon: "5-10 years", now: NOW });
    expect(narrativeProblem(n)).toBeNull();
    expect(n.uncertainties.split("\n").length).toBeGreaterThanOrEqual(3);
    expect(n.hope).toMatch(/^By 2036,/);
  });
});

describe("narrativeProblem", () => {
  const ok = { situation: "s", worry: "w", uncertainties: "a\nb", motion: "m", hope: "", focal: "How should we enter the market by 2036?" };
  it("accepts a complete narrative (hope may be empty)", () => {
    expect(narrativeProblem(ok)).toBeNull();
  });
  it("rejects missing keys and bad focal questions", () => {
    expect(narrativeProblem({ ...ok, worry: "" })).toMatch(/worry/);
    expect(narrativeProblem({ ...ok, focal: "Should we?" })).toMatch(/characters|How or What/);
    expect(narrativeProblem({ ...ok, focal: "Should we enter the market by 2036 or not?" })).toMatch(/How or What/);
  });
});
