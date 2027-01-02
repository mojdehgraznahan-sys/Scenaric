import { describe, expect, it } from "vitest";
import { nextAction, visitWindow } from "./next-step";
import type { StepStatus } from "./step-tracker";

const status = (done: Partial<StepStatus>): StepStatus => ({
  focal_question: false,
  knowledge: false,
  signals: false,
  matrix: false,
  futures: false,
  monitoring: false,
  strategy: false,
  ...done,
});
const through = (...ids: (keyof StepStatus)[]) => status(Object.fromEntries(ids.map((id) => [id, true])));

describe("nextAction", () => {
  it("is the first step that isn't done, with its rule and progress", () => {
    const a = nextAction(through("focal_question", "knowledge"), { step: "signals", have: 3 }, null);
    expect(a.route).toBe("/signals");
    expect(a.doneWhen).toContain("at least 4 signals");
    expect(a.soFar).toBe("You have 3 signals.");
  });
  it("ignores progress counted for a different step", () => {
    expect(nextAction(through("focal_question"), { step: "signals", have: 3 }, null).soFar).toBeNull();
  });
  describe("futures follows the tracker's rule (0071), pointing at the part that's short", () => {
    const s = through("focal_question", "knowledge", "signals", "matrix");
    it("fewer than four futures: build them on the Matrix", () => {
      expect(nextAction(s, { step: "futures", futures: 0, written: 0, rated: 0, chained: 0 }, null).route).toBe("/matrix");
    });
    it("written but not all rated: rate them", () => {
      const a = nextAction(s, { step: "futures", futures: 4, written: 4, rated: 2, chained: 0 }, null);
      expect(a.route).toBe("/futures");
      expect(a.soFar).toBe("So far: 4 of 4 written, 2 of 4 rated, 0 futures walked back.");
    });
    it("written and rated, none walked back: Storyline", () => {
      expect(nextAction(s, { step: "futures", futures: 4, written: 4, rated: 4, chained: 0 }, null).route).toBe("/storyline");
    });
  });
  it("with every step done, the decision waiting comes first", () => {
    const all = through("focal_question", "knowledge", "signals", "matrix", "futures", "monitoring", "strategy");
    expect(nextAction(all, null, { title: "Pause the pilot" }).kind).toBe("decision");
    expect(nextAction(all, null, null).kind).toBe("quiet");
  });
});

describe("visitWindow", () => {
  const now = new Date("2026-12-27T12:00:00Z");
  it("first visit: nothing to compare with", () => {
    expect(visitWindow(null, now).since).toBeNull();
  });
  it("a new sitting compares with the last visit and remembers it", () => {
    const w = visitWindow({ last_seen_at: "2026-12-26T09:00:00Z", previous_seen_at: "2026-12-20T09:00:00Z" }, now);
    expect(w.since).toBe("2026-12-26T09:00:00Z");
    expect(w.store.previous_seen_at).toBe("2026-12-26T09:00:00Z");
  });
  it("a reload in the same sitting keeps comparing with the visit before", () => {
    const w = visitWindow({ last_seen_at: "2026-12-27T11:50:00Z", previous_seen_at: "2026-12-26T09:00:00Z" }, now);
    expect(w.since).toBe("2026-12-26T09:00:00Z");
    expect(w.store.previous_seen_at).toBe("2026-12-26T09:00:00Z");
  });
});

describe("numbered steps", () => {
  it("says which step the next one is, so Home can show its number", () => {
    expect(nextAction(through("focal_question", "knowledge"), null, null).step).toBe("signals");
    expect(nextAction(through(), null, null)).toMatchObject({ step: "focal_question", route: "/setup", button: "Go to Setup" });
  });
  it("names a step with its number the same way everywhere", async () => {
    const { stepHeading, stepNumber } = await import("./step-tracker");
    expect(stepNumber("focal_question")).toBe(1);
    expect(stepHeading("signals")).toBe("Step 3 of 7 · Signals");
  });
});
