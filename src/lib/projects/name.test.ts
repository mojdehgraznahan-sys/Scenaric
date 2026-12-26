import { describe, expect, it } from "vitest";
import { isProjectNameTaken, nextCopyName, projectNameKey } from "./name";

const projects = [
  { id: "a", name: "APAC Expansion 2030" },
  { id: "b", name: "  Energy Futures " },
];

describe("projectNameKey", () => {
  it("trims and lower-cases", () => {
    expect(projectNameKey("  Foo Bar ")).toBe("foo bar");
  });
});

describe("isProjectNameTaken", () => {
  it("matches regardless of case and surrounding spaces", () => {
    expect(isProjectNameTaken(projects, "apac expansion 2030")).toBe(true);
    expect(isProjectNameTaken(projects, "Energy Futures")).toBe(true);
  });
  it("ignores the project being renamed", () => {
    expect(isProjectNameTaken(projects, "APAC EXPANSION 2030", "a")).toBe(false);
    expect(isProjectNameTaken(projects, "Energy Futures", "a")).toBe(true);
  });
  it("is false for new or blank names", () => {
    expect(isProjectNameTaken(projects, "Something new")).toBe(false);
    expect(isProjectNameTaken(projects, "   ")).toBe(false);
  });
});

describe("nextCopyName", () => {
  it("uses (Copy) when free", () => {
    expect(nextCopyName("Plan", ["Plan"])).toBe("Plan (Copy)");
  });
  it("counts up past copies already taken, ignoring case", () => {
    expect(nextCopyName("Plan", ["Plan", "plan (copy)", "Plan (Copy 2)"])).toBe("Plan (Copy 3)");
  });
});
