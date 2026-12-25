import { describe, expect, it } from "vitest";
import { genericQ2, isRankingQuestionsStale, rankingQuestionsProblem } from "./ranking-questions";

const row = {
  checkedTitle: "Grid capacity for fast charging",
  checkedPoleA: "Grid keeps pace",
  checkedPoleB: "Grid becomes the bottleneck",
  checkedChoices: ["Where to site depots", "Whether to lease or own chargers"],
};

describe("isRankingQuestionsStale", () => {
  it("is fresh for the same wording and the same choices in any order or case", () => {
    expect(
      isRankingQuestionsStale(row, row.checkedTitle, row.checkedPoleA, row.checkedPoleB, ["whether to lease or own chargers", "Where to site depots"])
    ).toBe(false);
  });
  it("goes stale when the title or either end changes", () => {
    expect(isRankingQuestionsStale(row, "Grid capacity", row.checkedPoleA, row.checkedPoleB, row.checkedChoices)).toBe(true);
    expect(isRankingQuestionsStale(row, row.checkedTitle, "Grid races ahead", row.checkedPoleB, row.checkedChoices)).toBe(true);
  });
  it("goes stale when a choice is added or removed", () => {
    expect(isRankingQuestionsStale(row, row.checkedTitle, row.checkedPoleA, row.checkedPoleB, ["Where to site depots"])).toBe(true);
  });
});

describe("rankingQuestionsProblem", () => {
  const ok1 = "If grid capacity swung hard either way, which of these choices would you make differently?";
  const ok2 = "By 2030, is it likelier the grid keeps pace, or becomes the bottleneck?";
  it("accepts two real questions where Q2 names both ends", () => {
    expect(rankingQuestionsProblem(ok1, ok2, row.checkedPoleA, row.checkedPoleB)).toBeNull();
  });
  it("rejects a statement, an overlong question, or a Q2 missing an end", () => {
    expect(rankingQuestionsProblem("Tick the choices it would change.", ok2, row.checkedPoleA, row.checkedPoleB)).toMatch(/Q1/);
    expect(rankingQuestionsProblem(ok1, `${"x".repeat(170)}?`, row.checkedPoleA, row.checkedPoleB)).toMatch(/longer/);
    expect(rankingQuestionsProblem(ok1, "Is it likelier the grid keeps pace?", row.checkedPoleA, row.checkedPoleB)).toMatch(/both ends/);
  });
});

describe("genericQ2", () => {
  it("keeps the v3 wording", () => {
    expect(genericQ2("5–10 years")).toBe("If you had to bet today, which front page is more likely over the next 5–10 years?");
  });
});
