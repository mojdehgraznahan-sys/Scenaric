// Summarises workspace_ai_usage() rows (0064: one row per project per month) into what the
// Billing tab shows: this month, last month, all time, the last few months, and each project.
// Pure and client-safe; months are calendar months in UTC, as the database groups them.
import { estimateCostUsd, totalTokens, type TokenCounts } from "./usage-cost";

export interface WorkspaceUsageRow {
  project_id: string | null;
  project_name: string | null;
  month: string; // "YYYY-MM-01"
  call_count: number;
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
}

export interface UsageTotals extends TokenCounts {
  callCount: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface WorkspaceAiUsage {
  thisMonth: UsageTotals;
  lastMonth: UsageTotals;
  allTime: UsageTotals;
  /** Most recent first, this month included, at most `MONTHS_SHOWN`. */
  months: { month: string; totals: UsageTotals }[];
  /** Busiest first (all-time cost). projectId null: setup before a project existed, or deleted projects. */
  byProject: { projectId: string | null; name: string | null; thisMonth: UsageTotals; allTime: UsageTotals }[];
}

export const MONTHS_SHOWN = 6;

const EMPTY: TokenCounts & { callCount: number } = { callCount: 0, inputTokens: 0, outputTokens: 0, cacheCreationInputTokens: 0, cacheReadInputTokens: 0 };

function add(a: TokenCounts & { callCount: number }, r: WorkspaceUsageRow) {
  return {
    callCount: a.callCount + Number(r.call_count),
    inputTokens: a.inputTokens + Number(r.input_tokens),
    outputTokens: a.outputTokens + Number(r.output_tokens),
    cacheCreationInputTokens: a.cacheCreationInputTokens + Number(r.cache_creation_input_tokens),
    cacheReadInputTokens: a.cacheReadInputTokens + Number(r.cache_read_input_tokens),
  };
}

function finish(t: TokenCounts & { callCount: number }): UsageTotals {
  return { ...t, totalTokens: totalTokens(t), estimatedCostUsd: estimateCostUsd(t) };
}

export function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

export function summariseWorkspaceUsage(rows: readonly WorkspaceUsageRow[], now: Date = new Date()): WorkspaceAiUsage {
  const thisKey = monthKey(now);
  const lastKey = monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)));

  let thisMonth = EMPTY, lastMonth = EMPTY, allTime = EMPTY;
  const byMonth = new Map<string, typeof EMPTY>();
  const byProject = new Map<string, { projectId: string | null; name: string | null; thisMonth: typeof EMPTY; allTime: typeof EMPTY }>();

  for (const r of rows) {
    const month = r.month.slice(0, 10);
    allTime = add(allTime, r);
    if (month === thisKey) thisMonth = add(thisMonth, r);
    if (month === lastKey) lastMonth = add(lastMonth, r);
    byMonth.set(month, add(byMonth.get(month) ?? EMPTY, r));

    const pk = r.project_id ?? "none";
    const p = byProject.get(pk) ?? { projectId: r.project_id, name: r.project_name, thisMonth: EMPTY, allTime: EMPTY };
    byProject.set(pk, {
      ...p,
      name: p.name ?? r.project_name,
      thisMonth: month === thisKey ? add(p.thisMonth, r) : p.thisMonth,
      allTime: add(p.allTime, r),
    });
  }

  const months: WorkspaceAiUsage["months"] = [];
  for (let i = 0; i < MONTHS_SHOWN; i++) {
    const key = monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)));
    months.push({ month: key, totals: finish(byMonth.get(key) ?? EMPTY) });
  }

  return {
    thisMonth: finish(thisMonth),
    lastMonth: finish(lastMonth),
    allTime: finish(allTime),
    months,
    byProject: Array.from(byProject.values())
      .map((p) => ({ projectId: p.projectId, name: p.name, thisMonth: finish(p.thisMonth), allTime: finish(p.allTime) }))
      .sort((a, b) => b.allTime.estimatedCostUsd - a.allTime.estimatedCostUsd),
  };
}
