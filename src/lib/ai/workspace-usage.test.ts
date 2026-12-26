import { describe, expect, it } from "vitest";
import { summariseWorkspaceUsage, type WorkspaceUsageRow } from "./workspace-usage";
import { estimateCostUsd } from "./usage-cost";

const row = (project: string | null, month: string, calls: number, input: number, output: number): WorkspaceUsageRow => ({
  project_id: project,
  project_name: project ? `Project ${project}` : null,
  month,
  call_count: calls,
  input_tokens: input,
  output_tokens: output,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
});

const now = new Date(Date.UTC(2026, 11, 25)); // 25 Dec 2026

describe("estimateCostUsd", () => {
  it("prices a million input and output tokens at Sonnet 5 rates", () => {
    expect(estimateCostUsd({ inputTokens: 1_000_000, outputTokens: 1_000_000, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 })).toBeCloseTo(12);
  });
});

describe("summariseWorkspaceUsage", () => {
  const rows = [row("a", "2026-12-01", 3, 1000, 500), row("b", "2026-12-01", 1, 200, 100), row("a", "2026-11-01", 2, 400, 200), row(null, "2026-06-01", 1, 50, 10)];
  const s = summariseWorkspaceUsage(rows, now);

  it("splits this month, last month and all time", () => {
    expect(s.thisMonth.callCount).toBe(4);
    expect(s.thisMonth.totalTokens).toBe(1800);
    expect(s.lastMonth.callCount).toBe(2);
    expect(s.allTime.callCount).toBe(7);
  });

  it("lists the last six months, newest first, including empty ones", () => {
    expect(s.months.map((m) => m.month)).toEqual(["2026-12-01", "2026-11-01", "2026-10-01", "2026-09-01", "2026-08-01", "2026-07-01"]);
    expect(s.months[2].totals.callCount).toBe(0);
  });

  it("breaks usage down by project, busiest first, with unlinked calls kept", () => {
    expect(s.byProject.map((p) => p.projectId)).toEqual(["a", "b", null]);
    expect(s.byProject[0].thisMonth.callCount).toBe(3);
    expect(s.byProject[0].allTime.callCount).toBe(5);
  });

  it("handles a workspace with no usage", () => {
    const empty = summariseWorkspaceUsage([], now);
    expect(empty.allTime.callCount).toBe(0);
    expect(empty.byProject).toEqual([]);
  });

  it("rolls last month over the new year", () => {
    const jan = summariseWorkspaceUsage([row("a", "2026-12-01", 1, 10, 10)], new Date(Date.UTC(2027, 0, 5)));
    expect(jan.lastMonth.callCount).toBe(1);
  });
});
