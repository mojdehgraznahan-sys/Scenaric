import { describe, expect, it } from "vitest";
import { isDueOn, monthStartUtc, nextRunAt } from "./scheduling";

const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 12));

describe("isDueOn", () => {
  it("never runs off, or on a day that isn't Sunday", () => {
    expect(isDueOn("off", day(2027, 1, 3))).toBe(false); // Sunday
    expect(isDueOn("weekly", day(2027, 1, 4))).toBe(false); // Monday
  });

  it("weekly runs every Sunday", () => {
    expect(isDueOn("weekly", day(2027, 1, 3))).toBe(true);
    expect(isDueOn("weekly", day(2027, 1, 24))).toBe(true);
  });

  it("monthly runs on the first Sunday only", () => {
    expect(isDueOn("monthly", day(2027, 2, 7))).toBe(true); // first Sunday of Feb 2027
    expect(isDueOn("monthly", day(2027, 2, 14))).toBe(false);
  });

  it("quarterly runs on the first Sunday of Jan, Apr, Jul, Oct", () => {
    expect(isDueOn("quarterly", day(2027, 4, 4))).toBe(true);
    expect(isDueOn("quarterly", day(2027, 5, 2))).toBe(false);
  });

  it("yearly runs on the first Sunday of January", () => {
    expect(isDueOn("yearly", day(2027, 1, 3))).toBe(true);
    expect(isDueOn("yearly", day(2027, 2, 7))).toBe(false);
  });
});

describe("nextRunAt", () => {
  it("finds the coming Sunday at the job's time", () => {
    const next = nextRunAt("news_feed", "weekly", new Date(Date.UTC(2026, 11, 26, 10))); // Sat 26 Dec 2026
    expect(next?.toISOString()).toBe("2026-12-27T19:00:00.000Z");
  });

  it("moves to next week once this Sunday's run time has passed", () => {
    const next = nextRunAt("news_feed", "weekly", new Date(Date.UTC(2026, 11, 27, 19, 30)));
    expect(next?.toISOString()).toBe("2027-01-03T19:00:00.000Z");
  });

  it("finds the first Sunday of the next quarter", () => {
    const next = nextRunAt("decision_scan", "quarterly", new Date(Date.UTC(2027, 0, 10)));
    expect(next?.toISOString()).toBe("2027-04-04T20:00:00.000Z");
  });

  it("is null when off", () => {
    expect(nextRunAt("digest", "off")).toBeNull();
  });
});

describe("monthStartUtc", () => {
  it("is the first moment of the month", () => {
    expect(monthStartUtc(new Date(Date.UTC(2027, 2, 15, 9))).toISOString()).toBe("2027-03-01T00:00:00.000Z");
  });
});
