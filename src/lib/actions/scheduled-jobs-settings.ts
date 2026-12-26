"use server";

// Settings › AI Analyst (scheduled jobs) and Settings › Billing (the monthly limit): what each
// scheduled AI job last did and typically costs, and what the workspace has spent on them this
// month against its limit (0067). Reads go through the signed-in user's session, so RLS keeps
// them to their own workspace.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, ForbiddenError } from "@/lib/ai/errors";
import { SCHEDULED_JOBS, monthStartUtc, type ScheduledJob } from "@/lib/scheduling";

export interface JobRunSummary {
  ranAt: string;
  status: "done" | "failed" | "skipped_limit";
  trigger: "schedule" | "manual";
  costUsd: number;
  error: string | null;
}

export interface ScheduledJobsOverview {
  jobs: Record<ScheduledJob, { lastRun: JobRunSummary | null; averageCostUsd: number | null }>;
  /** The whole workspace's job runs this month (scheduled and "Run now"). */
  spentThisMonthUsd: number;
  limitUsd: number;
  isOwner: boolean;
}

const MAX_LIMIT_USD = 1000;

export async function getScheduledJobsOverview(projectId: string | null): Promise<ScheduledJobsOverview> {
  const supabase = createClient();
  const [{ data: orgId }, { data: role }] = await Promise.all([supabase.rpc("current_org_id"), supabase.rpc("current_org_role")]);
  if (!orgId) throw new Error("No organization for the current user.");

  const [{ data: org, error: orgError }, { data: monthRuns, error: monthError }, projectRuns] = await Promise.all([
    supabase.from("orgs").select("scheduled_ai_monthly_limit_usd").eq("id", orgId).single(),
    supabase.from("scheduled_job_runs").select("cost_usd").eq("org_id", orgId).gte("ran_at", monthStartUtc().toISOString()),
    projectId
      ? supabase
          .from("scheduled_job_runs")
          .select("job, ran_at, status, trigger, cost_usd, error")
          .eq("project_id", projectId)
          .order("ran_at", { ascending: false })
          .limit(60)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (orgError) throw orgError;
  if (monthError) throw monthError;
  if (projectRuns.error) throw projectRuns.error;

  const jobs = Object.fromEntries(
    SCHEDULED_JOBS.map((job) => {
      const runs = (projectRuns.data ?? []).filter((r) => r.job === job);
      const last = runs[0];
      // Typical cost: the last three completed runs.
      const done = runs.filter((r) => r.status === "done").slice(0, 3);
      return [
        job,
        {
          lastRun: last
            ? { ranAt: last.ran_at, status: last.status, trigger: last.trigger, costUsd: Number(last.cost_usd), error: last.error }
            : null,
          averageCostUsd: done.length ? done.reduce((s, r) => s + Number(r.cost_usd), 0) / done.length : null,
        },
      ];
    })
  ) as ScheduledJobsOverview["jobs"];

  return {
    jobs,
    spentThisMonthUsd: (monthRuns ?? []).reduce((s, r) => s + Number(r.cost_usd), 0),
    limitUsd: Number(org.scheduled_ai_monthly_limit_usd),
    isOwner: role === "owner",
  };
}

/** Settings › Billing: owners set what scheduled AI jobs may spend per month. */
export async function updateScheduledJobsLimit(limitUsd: number): Promise<number> {
  if (!Number.isFinite(limitUsd) || limitUsd < 0 || limitUsd > MAX_LIMIT_USD) {
    throw new ValidationError(`Enter an amount between $0 and $${MAX_LIMIT_USD}.`);
  }
  const supabase = createClient();
  const [{ data: orgId }, { data: role }] = await Promise.all([supabase.rpc("current_org_id"), supabase.rpc("current_org_role")]);
  if (!orgId) throw new Error("No organization for the current user.");
  if (role !== "owner") throw new ForbiddenError("Only workspace owners can change the limit.");

  const rounded = Math.round(limitUsd * 100) / 100;
  const { error } = await supabase.from("orgs").update({ scheduled_ai_monthly_limit_usd: rounded }).eq("id", orgId);
  if (error) throw error;
  revalidatePath("/settings");
  return rounded;
}
