import { describe, expect, it } from "vitest";
import { eventSourceText, eventTitleProblem } from "./event-shape";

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
