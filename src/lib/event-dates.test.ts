import { describe, expect, it } from "vitest";
import { eventDateLabel, formatEventDate, localToday } from "./event-dates";

describe("localToday", () => {
  it("uses the local calendar day, not UTC's", () => {
    // 23:30 local on 14 March is still the 14th here, whatever UTC says.
    expect(localToday(new Date(2026, 2, 14, 23, 30))).toBe("2026-03-14");
    expect(localToday(new Date(2026, 0, 1, 0, 5))).toBe("2026-01-01");
  });
});

describe("formatEventDate", () => {
  it("shows the day, month and year as entered", () => {
    expect(formatEventDate("2026-03-14")).toBe("14 Mar 2026");
    expect(formatEventDate("2026-12-01")).toBe("1 Dec 2026");
  });
});

describe("eventDateLabel", () => {
  it("shows the window exactly as typed, and never invents one", () => {
    expect(eventDateLabel({ status: "possible", occurred_on: null, window_label: "2027–28" })).toBe("2027–28");
    expect(eventDateLabel({ status: "possible", occurred_on: null, window_label: null })).toBe("No date yet");
    expect(eventDateLabel({ status: "observed", occurred_on: "2026-03-14", window_label: null })).toBe("14 Mar 2026");
  });
});
