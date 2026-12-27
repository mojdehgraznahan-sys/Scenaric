import { describe, expect, it } from "vitest";
import { eventSourceText, eventTitleProblem, eventTitleWords, findNearDuplicate, isNearDuplicateTitle } from "./event-shape";

describe("eventTitleProblem", () => {
  it("accepts a single occurrence with an actor and an action", () => {
    expect(eventTitleProblem("Indonesia caps foreign ownership of grid-storage operators at 49%")).toBeNull();
  });
  it("rejects hedges, trends, and titles that are too short or too long", () => {
    expect(eventTitleProblem("Regulators could tighten local-content rules")).toMatch(/hedges/);
    expect(eventTitleProblem("Rising pressure on margins across the region")).toMatch(/trend/);
    expect(eventTitleProblem("Rules tighten")).toMatch(/too short/);
    expect(eventTitleProblem(Array.from({ length: 19 }, () => "word").join(" "))).toMatch(/longer/);
  });
});

describe("eventSourceText", () => {
  it("keeps an imagined event visibly imagined after it's confirmed", () => {
    expect(eventSourceText("imagined", { title: null, url: null })).toMatch(/^Imagined by AI/);
  });
  it("labels story events and keeps citations for sourced ones", () => {
    expect(eventSourceText("story", { title: null, url: null })).toBe("From your onboarding story");
    expect(eventSourceText("source", { title: "Reuters", url: "https://example.com/a" })).toBe("Reuters — https://example.com/a");
  });
});


describe("isNearDuplicateTitle", () => {
  it("catches rewordings of the same event", () => {
    expect(isNearDuplicateTitle("HS Solutions wins two data-center cabling contracts", "HS Solutions wins its first data-center cabling contracts")).toBe(true);
    expect(isNearDuplicateTitle("The IBEW organizes HS Solutions' field electricians", "IBEW organizes the field electricians at HS Solutions")).toBe(true);
    expect(isNearDuplicateTitle("DOL raises prevailing wage rates for low-voltage work", "DOL raises prevailing-wage rate for low voltage work")).toBe(true);
  });
  it("catches a shorter title fully contained in a longer one", () => {
    expect(isNearDuplicateTitle("Copper prices hit a record high", "Copper prices hit a record high as Chile mines strike")).toBe(true);
  });
  it("keeps genuinely different events apart", () => {
    expect(isNearDuplicateTitle("HS Solutions wins a data-center cabling contract", "A competitor wins a data-center cabling contract in Phoenix")).toBe(false);
    expect(isNearDuplicateTitle("Copper prices hit a record high", "Copper prices fall to a five-year low")).toBe(false);
    expect(isNearDuplicateTitle("Congress repeals the Davis-Bacon Act", "The DOL expands Davis-Bacon coverage to private data centers")).toBe(false);
  });
  it("ignores empty or stop-word-only titles", () => {
    expect(isNearDuplicateTitle("", "anything at all here")).toBe(false);
    expect(eventTitleWords("the of and").size).toBe(0);
  });
});

describe("findNearDuplicate", () => {
  it("returns the matching existing title, or null", () => {
    const existing = ["Union vote passes at HS Solutions", "Copper prices hit a record high"];
    expect(findNearDuplicate("Copper prices hit record highs", existing)).toBe("Copper prices hit a record high");
    expect(findNearDuplicate("A new rival opens in Tucson", existing)).toBeNull();
  });
});
