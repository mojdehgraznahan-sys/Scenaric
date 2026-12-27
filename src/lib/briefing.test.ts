import { describe, expect, it } from "vitest";
import { buildBriefing, renderBriefingHtml } from "./briefing";
import type { DecisionsData } from "@/lib/actions/decisions";

// Only the fields buildBriefing reads.
const base = {
  targetScenarioId: null,
  healthByScenario: {},
  evidenceByScenario: {},
  momentumByScenario: {},
  actions: [],
  tracked: [],
  revision: null,
} as unknown as DecisionsData;
const scenarios = [{ id: "s1", name: "Open Seas", color: "#000" }];

const seed = { level: 2, observedAt: "2026-12-01", cite: "Seeded from…", sourceTitle: null, sourceUrl: null, changedBy: "user" as const, changedByName: null };
const scan = { level: 3, observedAt: "2026-12-20", cite: "Quoted <b>line</b>", sourceTitle: "Outlet", sourceUrl: null, changedBy: "scan" as const, changedByName: null };

describe("buildBriefing.hasContent", () => {
  it("is empty with no target, no decisions and no evidence changes", () => {
    expect(buildBriefing(base, scenarios, "CEO").hasContent).toBe(false);
  });
  it("has content once a target is set", () => {
    expect(buildBriefing({ ...base, targetScenarioId: "s1" }, scenarios, "CEO").hasContent).toBe(true);
  });
  it("has content with a pending decision for that audience only", () => {
    const actions = [{ id: "a1", status: "pending", audience: "cso", urgency: "high", title: "T", body: "B" }];
    const data = { ...base, actions } as unknown as DecisionsData;
    expect(buildBriefing(data, scenarios, "CEO").hasContent).toBe(false);
    expect(buildBriefing(data, scenarios, "CSO").hasContent).toBe(true);
  });
  it("starting estimates alone don't count; a cited scan change does", () => {
    const row = { eventId: "e1", title: "Event", impact: 3, currentLevel: 2, history: [seed] };
    expect(buildBriefing({ ...base, tracked: [row] } as unknown as DecisionsData, scenarios, "CEO").hasContent).toBe(false);
    const moved = { ...row, currentLevel: 3, history: [seed, scan] };
    expect(buildBriefing({ ...base, tracked: [moved] } as unknown as DecisionsData, scenarios, "CEO").hasContent).toBe(true);
  });
});

describe("buildBriefing with tied targets", () => {
  it("names the route to every tied target", () => {
    const two = [...scenarios, { id: "s2", name: "Walled Gardens", color: "#111" }];
    const b = buildBriefing({ ...base, targetScenarioIds: ["s1", "s2"], targetScenarioId: "s1" } as unknown as DecisionsData, two, "CEO");
    expect(b.headline).toContain("Open Seas");
    expect(b.headline).toContain("Walled Gardens");
    expect(b.momentum.filter((m) => m.isTarget).map((m) => m.id)).toEqual(["s1", "s2"]);
  });
});

describe("renderBriefingHtml", () => {
  it("escapes everything written by people or the AI", () => {
    const moved = { eventId: "e1", title: "<script>x</script>", impact: 3, currentLevel: 3, history: [seed, scan] };
    const b = buildBriefing({ ...base, tracked: [moved] } as unknown as DecisionsData, scenarios, "CEO");
    const html = renderBriefingHtml("A & B", b, "CEO", null);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("A &amp; B");
    expect(html).toContain("Quoted &lt;b&gt;line&lt;/b&gt;");
  });
});
