// The sample project must be complete (every step done) and tell the demo's story: the team
// aims for Open Harvest, while the evidence moves toward Shared Scarcity.
import { describe, expect, it } from "vitest";
import { SAMPLE } from "./kettlebrook";
import { topRatedFutures } from "@/lib/target-suggestion";
import { buildHistFromHistory, momentum, windowPoints, type LikelihoodLevel, type TrackedEvent } from "@/lib/decision-model";
import { horizonRange } from "@/lib/scenarios/backcast";

const forceKeys = new Set(SAMPLE.forces.map((f) => f.key));
const eventKeys = new Set(SAMPLE.events.map((e) => e.key));
const futureKeys = new Set(SAMPLE.futures.map((f) => f.key));

describe("sample project: references", () => {
  it("every reference points at something that exists", () => {
    for (const p of SAMPLE.placements) expect(forceKeys.has(p.force), p.force).toBe(true);
    expect(forceKeys.has(SAMPLE.axes.x) && forceKeys.has(SAMPLE.axes.y)).toBe(true);
    for (const e of SAMPLE.events) {
      if (e.force) expect(forceKeys.has(e.force), e.key).toBe(true);
      for (const k of e.supports ?? []) expect(futureKeys.has(k), `${e.key} → ${k}`).toBe(true);
    }
    for (const l of SAMPLE.levers) expect(eventKeys.has(l.event), l.event).toBe(true);
    for (const a of SAMPLE.actions) expect(eventKeys.has(a.event), a.event).toBe(true);
    for (const i of SAMPLE.initiatives) expect(eventKeys.has(i.target.event), i.title).toBe(true);
    const optionKeys = new Set(SAMPLE.options.map((o) => o.key));
    for (const m of SAMPLE.route) expect(m.link.kind === "option" ? optionKeys.has(m.link.key) : eventKeys.has(m.link.key), m.title).toBe(true);
    for (const i of SAMPLE.insights) expect(SAMPLE.sources.some((s) => s.key === i.source)).toBe(true);
  });

  it("chains stay inside the horizon", () => {
    const [lo, hi] = horizonRange(SAMPLE.project.horizon);
    expect(SAMPLE.project.targetOffset).toBeGreaterThanOrEqual(lo);
    expect(SAMPLE.project.targetOffset).toBeLessThanOrEqual(hi);
    for (const f of SAMPLE.futures) for (const c of SAMPLE.chains[f.key]) expect(c.year).toBeLessThanOrEqual(SAMPLE.project.targetOffset);
  });
});

describe("sample project: every step is done (compute_step_status, 0071)", () => {
  it("has a focal question, insights, at least 4 forces and two axes", () => {
    expect(SAMPLE.project.focal.length).toBeGreaterThan(15);
    expect(SAMPLE.insights.length).toBeGreaterThanOrEqual(1);
    expect(SAMPLE.forces.length).toBeGreaterThanOrEqual(4);
    expect(SAMPLE.axes.x).not.toBe(SAMPLE.axes.y);
  });
  it("has four written, rated futures in four quadrants, each walked back", () => {
    expect(SAMPLE.futures).toHaveLength(4);
    expect(new Set(SAMPLE.futures.map((f) => f.quadrant)).size).toBe(4);
    for (const f of SAMPLE.futures) {
      expect(f.postcard.headline && f.rating).toBeTruthy();
      expect(SAMPLE.chains[f.key].length).toBeGreaterThan(0);
    }
  });
  it("tracks at least 12 events and has at least 3 strategic options", () => {
    expect(SAMPLE.events.filter((e) => (e.supports ?? []).length > 0).length).toBeGreaterThanOrEqual(12);
    expect(SAMPLE.options.length).toBeGreaterThanOrEqual(3);
  });
});

describe("sample project: the story it tells", () => {
  it("has one clear target: Open Harvest", () => {
    const ratings = Object.fromEntries(SAMPLE.futures.map((f) => [f.key, f.rating]));
    expect(topRatedFutures(SAMPLE.futures.map((f) => f.key), ratings)).toEqual(["oh"]);
  });

  it("the evidence moves toward Shared Scarcity", () => {
    const now = new Date();
    const points = windowPoints(now);
    const at = (w: number) => new Date(now.getTime() - w * 7 * 86_400_000).toISOString();
    const tracked: TrackedEvent[] = SAMPLE.events
      .filter((e) => (e.supports ?? []).length > 0)
      .map((e) => ({
        eventId: e.key,
        impact: e.impact,
        phase: e.phase ?? "precursors",
        lever: null,
        supports: e.supports ?? [],
        hist: buildHistFromHistory((e.history ?? []).map((h) => ({ level: h[1], observedAt: at(h[0]) })), points, 2 as LikelihoodLevel),
      }));
    const score = (k: string) => momentum(k, tracked).score;
    const scores = Object.fromEntries(SAMPLE.futures.map((f) => [f.key, score(f.key)]));
    expect(Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0]).toBe("ss");
    expect(scores.ss).toBeGreaterThan(0);
  });

  it("every evidence change cites an illustrative source, after a starting estimate", () => {
    for (const e of SAMPLE.events) {
      const h = e.history ?? [];
      h.forEach((row, i) => {
        expect(row[1] >= 0 && row[1] <= 4, e.key).toBe(true);
        if (i === 0) expect(row.length, `${e.key} starting estimate`).toBe(2);
        else {
          expect(row[2], `${e.key} cite`).toBeTruthy();
          expect(String(row[3]).startsWith("Sample:"), `${e.key} source`).toBe(true);
          expect(row[0], `${e.key} order`).toBeLessThan(h[i - 1][0]);
        }
      });
    }
    for (const s of SAMPLE.sources) expect(s.name.startsWith("Sample:")).toBe(true);
  });
});
