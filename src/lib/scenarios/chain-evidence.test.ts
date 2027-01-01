import { describe, expect, it } from "vitest";
import { checkChainSteps, type DraftChainStep } from "./chain-evidence";

const offered = new Map([
  ["ev1", "Central bank raises rates twice"],
  ["ev2", "A rival launches same-day delivery"],
]);
const step = (basis: DraftChainStep["basis"], from_event_id: string | null = null, title = "Something happens"): DraftChainStep => ({ title, basis, from_event_id });

describe("checkChainSteps", () => {
  it("keeps an offered evidence event, with its own wording", () => {
    const [s] = checkChainSteps([step("evidence", "ev1", "Rates go up (reworded)")], offered, 2);
    expect(s).toMatchObject({ basis: "evidence", from_event_id: "ev1", title: "Central bank raises rates twice" });
  });

  it("turns an unknown or repeated evidence id into a new step", () => {
    const out = checkChainSteps([step("evidence", "ev1"), step("evidence", "ev1"), step("evidence", "nope"), step("evidence", null)], offered, 2);
    expect(out.map((s) => s.basis)).toEqual(["evidence", "new", "new", "new"]);
    expect(out.slice(1).every((s) => s.from_event_id === null)).toBe(true);
  });

  it("treats a step that names an offered event as evidence even if labelled otherwise", () => {
    const [s] = checkChainSteps([step("new", "ev2")], offered, 2);
    expect(s).toMatchObject({ basis: "evidence", from_event_id: "ev2", title: "A rival launches same-day delivery" });
  });

  it("caps imagined steps", () => {
    const out = checkChainSteps([step("imagined"), step("imagined"), step("imagined")], offered, 2);
    expect(out.map((s) => s.basis)).toEqual(["imagined", "imagined", "new"]);
  });

  it("leaves new steps alone, and never lets them carry an event id", () => {
    const [s] = checkChainSteps([step("new", null, "A new step")], offered, 2);
    expect(s).toMatchObject({ basis: "new", from_event_id: null, title: "A new step" });
  });
});
