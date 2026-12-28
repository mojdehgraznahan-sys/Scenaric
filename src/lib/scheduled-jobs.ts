// Server-only. Runs the four scheduled AI jobs (news feed, decision scan, indicator monitoring,
// digest) for every project that has them due, and records each run in scheduled_job_runs
// (0067_scheduled_job_frequencies.sql). Called by the Sunday cron routes (runScheduledJob) and
// by "Run now" in Settings › AI Analyst (runJobNow).
//
// What keeps the cost down:
//  * a project only runs a job when its frequency says it's due (src/lib/scheduling.ts);
//  * the jobs due together share one news search per project (ai-news-feed.ts, `scheduled`);
//  * each workspace has a monthly limit for scheduled runs; once it's reached, scheduled runs
//    are skipped until next month ("Run now" still works, and still counts toward the total).
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { estimateCostUsd } from "@/lib/ai/usage-cost";
import {
  FREQUENCY_COLUMN,
  LOOKBACK_LABELS,
  RERUN_GUARD_MS,
  WEB_SEARCH_ALLOWANCE_USD,
  isDueOn,
  isJobFrequency,
  monthStartUtc,
  type JobFrequency,
  type ScheduledJob,
} from "@/lib/scheduling";
import { runNewsFeedForProject } from "@/lib/actions/ai-news-items";
import { runDecisionScanForProject } from "@/lib/actions/decision-scan";
import { runIndicatorMonitoringForProject } from "@/lib/actions/indicators-monitoring";
import { computeAndSendDigestForProject, type DigestPeriod } from "@/lib/actions/weekly-digest";

type Admin = ReturnType<typeof createAdminClient>;
type ActiveFrequency = Exclude<JobFrequency, "off">;

const DIGEST_PERIODS: Record<ActiveFrequency, DigestPeriod> = {
  weekly: { adjective: "Weekly", noun: "week", days: 7 },
  monthly: { adjective: "Monthly", noun: "month", days: 31 },
  quarterly: { adjective: "Quarterly", noun: "quarter", days: 92 },
  yearly: { adjective: "Yearly", noun: "year", days: 366 },
};

async function runJobForProject(admin: Admin, job: ScheduledJob, projectId: string, batchId: string, frequency: ActiveFrequency, now: Date) {
  // Same lookback and same date → the jobs due together make the identical news search.
  const scheduled = { lookback: LOOKBACK_LABELS[frequency], period: now.toISOString().slice(0, 10) };
  switch (job) {
    case "news_feed":
      await runNewsFeedForProject(projectId, batchId, scheduled);
      return;
    case "decision_scan":
      await runDecisionScanForProject(projectId, batchId, scheduled);
      return;
    case "indicator_monitoring":
      await runIndicatorMonitoringForProject(projectId, batchId, scheduled);
      return;
    case "digest":
      await computeAndSendDigestForProject(admin, projectId, DIGEST_PERIODS[frequency]);
      return;
  }
}

/** What one run cost: its logged token usage, plus an allowance for each web search it made. */
async function costOfRun(admin: Admin, projectId: string, batchId: string): Promise<number> {
  const { data, error } = await admin
    .from("ai_runs")
    .select("input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens, used_web_search")
    .eq("project_id", projectId)
    .eq("batch_id", batchId);
  if (error) {
    console.error("[scheduled-jobs] couldn't read the run's AI usage", error);
    return 0;
  }
  return data.reduce(
    (sum, r) =>
      sum +
      estimateCostUsd({
        inputTokens: r.input_tokens ?? 0,
        outputTokens: r.output_tokens ?? 0,
        cacheCreationInputTokens: r.cache_creation_input_tokens ?? 0,
        cacheReadInputTokens: r.cache_read_input_tokens ?? 0,
      }) +
      (r.used_web_search ? WEB_SEARCH_ALLOWANCE_USD : 0),
    0
  );
}

/** What a workspace's job runs (scheduled and "Run now") have cost so far this month. */
export async function workspaceJobSpendThisMonth(admin: Admin, orgId: string, now: Date = new Date()): Promise<number> {
  const { data, error } = await admin.from("scheduled_job_runs").select("cost_usd").eq("org_id", orgId).gte("ran_at", monthStartUtc(now).toISOString());
  if (error) throw error;
  return data.reduce((sum, r) => sum + Number(r.cost_usd), 0);
}

async function recordRun(
  admin: Admin,
  row: { projectId: string; orgId: string; job: ScheduledJob; trigger: "schedule" | "manual"; status: "done" | "failed" | "skipped_limit"; error?: string; batchId?: string; cost?: number }
) {
  const { error } = await admin.from("scheduled_job_runs").insert({
    project_id: row.projectId,
    org_id: row.orgId,
    job: row.job,
    trigger: row.trigger,
    status: row.status,
    error: row.error ?? null,
    batch_id: row.batchId ?? null,
    cost_usd: Math.round((row.cost ?? 0) * 10000) / 10000,
  });
  if (error) console.error("[scheduled-jobs] couldn't record a job run", error);
}

export interface ScheduledJobSummary {
  job: ScheduledJob;
  ran: number;
  failed: number;
  skippedLimit: number;
  notDue: number;
  errors: { projectId: string; message: string }[];
}

/** Cron entry point: runs `job` for every project that has it due today. */
export async function runScheduledJob(job: ScheduledJob, now: Date = new Date()): Promise<ScheduledJobSummary> {
  const admin = createAdminClient();
  const summary: ScheduledJobSummary = { job, ran: 0, failed: 0, skippedLimit: 0, notDue: 0, errors: [] };

  const [{ data: allProjects, error }, { data: sampleOrgs }] = await Promise.all([
    admin.from("projects").select("id, org_id").eq("archived", false),
    admin.from("orgs").select("id").eq("is_sample", true),
  ]);
  if (error) throw error;
  // Never the read-only sample project (0077): its settings are off anyway, this makes sure.
  const sampleOrgIds = new Set((sampleOrgs ?? []).map((o) => o.id));
  const projects = allProjects.filter((p) => !sampleOrgIds.has(p.org_id));
  if (projects.length === 0) return summary;

  const column = FREQUENCY_COLUMN[job];
  const { data: settings, error: settingsError } = await admin.from("project_ai_settings").select(`project_id, ${column}`).in(
    "project_id",
    projects.map((p) => p.id)
  );
  if (settingsError) throw settingsError;
  const frequencyByProject = new Map<string, JobFrequency>(
    (settings as unknown as Record<string, string>[]).map((r) => [r.project_id, isJobFrequency(r[column]) ? r[column] : "off"])
  );

  const due = projects.filter((p) => isDueOn(frequencyByProject.get(p.id) ?? "off", now));
  summary.notDue = projects.length - due.length;
  if (due.length === 0) return summary;

  // A scheduled run already done this week (a retried cron, say) isn't repeated.
  const { data: recent, error: recentError } = await admin
    .from("scheduled_job_runs")
    .select("project_id")
    .eq("job", job)
    .eq("trigger", "schedule")
    .eq("status", "done")
    .gte("ran_at", new Date(now.getTime() - RERUN_GUARD_MS).toISOString());
  if (recentError) throw recentError;
  const alreadyRan = new Set(recent.map((r) => r.project_id));

  const orgIds = Array.from(new Set(due.map((p) => p.org_id)));
  const { data: orgs, error: orgsError } = await admin.from("orgs").select("id, scheduled_ai_monthly_limit_usd").in("id", orgIds);
  if (orgsError) throw orgsError;
  const limitByOrg = new Map(orgs.map((o) => [o.id, Number(o.scheduled_ai_monthly_limit_usd)]));
  const spendByOrg = new Map<string, number>();

  for (const project of due) {
    if (alreadyRan.has(project.id)) continue;
    const frequency = frequencyByProject.get(project.id) as ActiveFrequency;

    if (!spendByOrg.has(project.org_id)) spendByOrg.set(project.org_id, await workspaceJobSpendThisMonth(admin, project.org_id, now));
    const spent = spendByOrg.get(project.org_id)!;
    const limit = limitByOrg.get(project.org_id) ?? 5;
    // The digest is nearly free; it still runs once the limit is reached.
    if (job !== "digest" && spent >= limit) {
      summary.skippedLimit += 1;
      await recordRun(admin, { projectId: project.id, orgId: project.org_id, job, trigger: "schedule", status: "skipped_limit" });
      continue;
    }

    const batchId = crypto.randomUUID();
    let status: "done" | "failed" = "done";
    let message: string | undefined;
    try {
      await runJobForProject(admin, job, project.id, batchId, frequency, now);
      summary.ran += 1;
    } catch (err) {
      status = "failed";
      message = err instanceof Error ? err.message : String(err);
      summary.failed += 1;
      summary.errors.push({ projectId: project.id, message });
    }
    const cost = await costOfRun(admin, project.id, batchId);
    spendByOrg.set(project.org_id, spent + cost);
    await recordRun(admin, { projectId: project.id, orgId: project.org_id, job, trigger: "schedule", status, error: message, batchId, cost });
  }

  return summary;
}

/**
 * "Run now" (Settings › AI Analyst): runs one job for one project immediately, whatever its
 * schedule, and records it. It doesn't move the schedule and isn't stopped by the monthly limit.
 * The caller has already checked the person may edit this project.
 */
export async function runJobNow(projectId: string, job: ScheduledJob): Promise<{ status: "done" | "failed"; error?: string; costUsd: number }> {
  const admin = createAdminClient();
  const { data: project, error } = await admin.from("projects").select("org_id").eq("id", projectId).single();
  if (error) throw error;
  const { data: settings } = await admin.from("project_ai_settings").select("*").eq("project_id", projectId).maybeSingle();
  const set = settings?.[FREQUENCY_COLUMN[job]];
  // An Off job run by hand looks back a week, like a weekly one.
  const frequency: ActiveFrequency = isJobFrequency(set) && set !== "off" ? set : "weekly";

  const batchId = crypto.randomUUID();
  const now = new Date();
  let status: "done" | "failed" = "done";
  let message: string | undefined;
  try {
    await runJobForProject(admin, job, projectId, batchId, frequency, now);
  } catch (err) {
    status = "failed";
    message = err instanceof Error ? err.message : String(err);
  }
  const cost = await costOfRun(admin, projectId, batchId);
  await recordRun(admin, { projectId, orgId: project.org_id, job, trigger: "manual", status, error: message, batchId, cost });
  return { status, error: message, costUsd: cost };
}
