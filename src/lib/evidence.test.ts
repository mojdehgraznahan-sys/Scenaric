import { describe, expect, it } from "vitest";
import { eventEvidence, healthDisplay, momentumDisplay, scenarioEvidence, type EventEvidence } from "./evidence";
import type { HistoryEntry } from "./decision-tracking";
import type { HealthResult, MomentumResult } from "./decision-model";

const seed = (observedAt: string, level = 3): HistoryEntry => ({
  level,
  observedAt,
  cite: "Seeded from the event's existing likelihood.",
  sourceTitle: null,
  sourceUrl: null,
  changedBy: "user",
  changedByName: null,
});
const scan = (observedAt: string, level = 4): HistoryEntry => ({
  level,
  observedAt,
  cite: "Quoted from the article.",
  sourceTitle: "Some outlet",
  sourceUrl: null,
  changedBy: "scan",
  changedByName: null,
});

describe("eventEvidence", () => {
  it("a starting estimate with no scan since is neither confirmed nor checked", () => {
    expect(eventEvidence({ history: [seed("2026-12-01")], trackedSince: "2026-12-01" }, null)).toEqual({ confirmed: false, checked: false });
  });
  it("a scan after tracking began counts as checked, not confirmed", () => {
    expect(eventEvidence({ history: [seed("2026-12-01")], trackedSince: "2026-12-01" }, "2026-12-07")).toEqual({ confirmed: false, checked: true });
  });
  it("a cited scan change confirms the level", () => {
    expect(eventEvidence({ history: [seed("2026-12-01"), scan("2026-12-07")], trackedSince: "2026-12-01" }, "2026-12-07")).toEqual({ confirmed: true, checked: true });
  });
  it("a named team member's edit confirms the level", () => {
    const edit: HistoryEntry = { ...seed("2026-12-03", 2), cite: "Updated manually in Signals.", changedByName: "Sam" };
    expect(eventEvidence({ history: [seed("2026-12-01"), edit], trackedSince: "2026-12-01" }, null).confirmed).toBe(true);
  });
});

describe("scenarioEvidence", () => {
  const now = new Date("2026-12-26T00:00:00Z");
  const rows = [
    { eventId: "e1", supports: ["s1"], trackedSince: "2026-12-20T00:00:00Z" },
    { eventId: "e2", supports: ["s1"], trackedSince: "2026-10-01T00:00:00Z" },
  ];
  const ev = (checked: boolean): Record<string, EventEvidence> => ({ e1: { confirmed: false, checked }, e2: { confirmed: false, checked } });

  it("no events tracked", () => {
    expect(scenarioEvidence("s2", rows, ev(true), 0, now).kind).toBe("no_events");
  });
  it("unchecked when no event has been looked at", () => {
    expect(scenarioEvidence("s1", rows, ev(false), 0, now).kind).toBe("unchecked");
  });
  it("too early when nothing moved and tracking is recent", () => {
    const recent = [{ eventId: "e1", supports: ["s1"], trackedSince: "2026-12-20T00:00:00Z" }];
    expect(scenarioEvidence("s1", recent, ev(true), 0, now).kind).toBe("too_early");
  });
  it("ok once tracked long enough, even if nothing moved", () => {
    expect(scenarioEvidence("s1", rows, ev(true), 0, now).kind).toBe("ok");
  });
  it("ok as soon as something moved", () => {
    const recent = [{ eventId: "e1", supports: ["s1"], trackedSince: "2026-12-20T00:00:00Z" }];
    expect(scenarioEvidence("s1", recent, ev(true), 4, now).kind).toBe("ok");
  });
});

describe("momentumDisplay / healthDisplay", () => {
  const m: MomentumResult = { score: 0, label: "Steady", contrib: [] };
  const h = { label: "On course" } as HealthResult;
  it("never says Steady or On course without evidence", () => {
    const unchecked = { kind: "unchecked" as const, tracked: 3, checked: 0, since: null };
    expect(momentumDisplay(m, unchecked).label).toBe("Not enough information yet");
    expect(healthDisplay(h, unchecked)).toBeNull();
  });
  it("shows the real label once there is enough evidence", () => {
    const ok = { kind: "ok" as const, tracked: 3, checked: 3, since: "2026-10-01" };
    expect(momentumDisplay(m, ok).label).toBe("Steady");
    expect(healthDisplay(h, ok)).toBe("On course");
  });
});
