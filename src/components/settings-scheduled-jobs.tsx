"use client";

// Settings › AI Analyst › Scheduled AI jobs: how often each of the four scheduled jobs runs for
// this project (Off / Weekly / Monthly / Quarterly / Yearly), when it runs next, what it costs,
// how it last went, and "Run now". Plus the workspace's spend this month against its limit,
// which owners change in Settings › Billing. Rules: src/lib/scheduling.ts; runner:
// src/lib/scheduled-jobs.ts.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getScheduledJobsOverview, type ScheduledJobsOverview } from "@/lib/actions/scheduled-jobs-settings";
import {
  FREQUENCY_COLUMN,
  FREQUENCY_LABELS,
  JOB_FREQUENCIES,
  RUNS_PER_MONTH,
  SCHEDULED_JOBS,
  TYPICAL_RUN_COST_USD,
  nextRunAt,
  type JobFrequency,
  type ScheduledJob,
} from "@/lib/scheduling";
import type { ProjectAiSettings } from "@/lib/actions/project-ai-settings";
import { listDigestRecipients, setMyDigestSubscription, type DigestRecipient } from "@/lib/actions/digest-recipients";

const JOB_TEXT: Record<ScheduledJob, { title: string; body: string }> = {
  news_feed: { title: "News feed", body: "Finds recent news on your focal question and adds it to Home's news feed." },
  decision_scan: { title: "Decision scan", body: "Checks the news against your tracked events, updates their likelihood and suggests actions." },
  indicator_monitoring: { title: "Monitoring scan", body: "Checks the news against your monitoring indicators and updates their status." },
  digest: { title: "Digest email", body: "Emails a summary of new signals, alerts and news for the period to the people who choose to get it." },
};

const usd = (n: number) => (n > 0 && n < 0.01 ? "< $0.01" : `$${n.toFixed(2)}`);
const when = (d: Date) => d.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function ScheduledJobsPanel({
  projectId,
  settings,
  readOnly,
  onFrequencyChange,
  toast,
}: {
  projectId: string;
  settings: ProjectAiSettings | null;
  readOnly: boolean;
  onFrequencyChange: (column: (typeof FREQUENCY_COLUMN)[ScheduledJob], frequency: JobFrequency) => void;
  toast: (message: string) => void;
}) {
  const [overview, setOverview] = React.useState<ScheduledJobsOverview | null>(null);
  const [running, setRunning] = React.useState<ScheduledJob | null>(null);
  // Digest recipients are opt-in per person (0074).
  const [recipients, setRecipients] = React.useState<DigestRecipient[] | null>(null);
  const [subscribing, setSubscribing] = React.useState(false);
  const loadRecipients = React.useCallback(() => {
    listDigestRecipients(projectId)
      .then(setRecipients)
      .catch((err) => console.error("[settings] failed to load digest recipients", err));
  }, [projectId]);
  React.useEffect(() => {
    loadRecipients();
  }, [loadRecipients]);
  const imSubscribed = !!recipients?.some((r) => r.isCurrentUser);
  const setSubscribed = async (on: boolean) => {
    setSubscribing(true);
    try {
      await setMyDigestSubscription(projectId, on);
      loadRecipients();
    } catch (err) {
      console.error("[settings] failed to update digest subscription", err);
      toast("Couldn't update that. Try again.");
    } finally {
      setSubscribing(false);
    }
  };

  const load = React.useCallback(() => {
    getScheduledJobsOverview(projectId)
      .then(setOverview)
      .catch((err) => console.error("[settings] failed to load scheduled jobs", err));
  }, [projectId]);
  React.useEffect(() => {
    load();
  }, [load]);

  const runNow = async (job: ScheduledJob) => {
    setRunning(job);
    try {
      const res = await fetch(`/api/projects/${projectId}/jobs/${job}`, { method: "POST" });
      const body = (await res.json().catch(() => null)) as { status?: string; costUsd?: number; error?: string } | null;
      if (!res.ok) throw new Error(body?.error || `Request failed (${res.status}).`);
      toast(body?.status === "done" ? `${JOB_TEXT[job].title} finished (${usd(body?.costUsd ?? 0)}).` : `${JOB_TEXT[job].title} didn't finish. Try again later.`);
    } catch (err) {
      console.error("[settings] run now failed", err);
      toast(`Couldn't run ${JOB_TEXT[job].title.toLowerCase()}. Try again.`);
    } finally {
      setRunning(null);
      load();
    }
  };

  const spent = overview?.spentThisMonthUsd ?? 0;
  const limit = overview?.limitUsd ?? 5;
  const atLimit = !!overview && spent >= limit;

  return (
    <div className="rounded-[10px] border border-border bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-sm font-semibold text-brand-dark">Scheduled AI jobs</div>
        {overview && (
          <span className={cn("text-[12px]", atLimit ? "font-semibold text-[#B91C1C]" : "text-muted-foreground")}>
            Workspace this month: {usd(spent)} of {usd(limit)}
            {atLimit ? " · limit reached, scheduled runs paused" : ""}
          </span>
        )}
      </div>
      <p className="m-0 mt-1 text-[12.5px] leading-[1.5] text-muted-foreground">
        Jobs run on Sunday evening so everything is ready on Monday morning. Monthly, quarterly and yearly jobs run on the first Sunday of the
        period. Jobs due the same evening share one news search. {overview?.isOwner ? "Change the monthly limit in Billing." : "Owners set the monthly limit in Billing."}
      </p>

      <div className="mt-2 flex flex-col">
        {SCHEDULED_JOBS.map((job, i) => {
          const column = FREQUENCY_COLUMN[job];
          const frequency = (settings?.[column] ?? "off") as JobFrequency;
          const next = nextRunAt(job, frequency);
          const info = overview?.jobs[job];
          const perRun = info?.averageCostUsd ?? TYPICAL_RUN_COST_USD[job];
          const perMonth = perRun * RUNS_PER_MONTH[frequency];
          const last = info?.lastRun;
          return (
            <div key={job} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1.5 py-3", i > 0 && "border-t border-[#F3F4F6]")}>
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-brand-dark">{JOB_TEXT[job].title}</div>
                <div className="text-[12px] leading-[1.45] text-muted-foreground">{JOB_TEXT[job].body}</div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-text-3">
                  <span>{next ? `Next run: ${when(next)}` : "Not scheduled"}</span>
                  <span>
                    ≈ {usd(perRun)} a run{info?.averageCostUsd == null ? " (typical)" : ""}
                    {frequency !== "off" ? ` · ≈ ${usd(perMonth)} a month` : ""}
                  </span>
                  {job === "digest" && (
                    <span>
                      Goes to:{" "}
                      {!recipients
                        ? "…"
                        : recipients.length === 0
                          ? "nobody yet"
                          : recipients.map((r) => (r.isCurrentUser ? "you" : r.name || r.email)).join(", ")}
                    </span>
                  )}
                  {last && (
                    <span className={last.status === "done" ? "" : "text-[#B45309]"}>
                      Last run {new Date(last.ranAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                      {last.trigger === "manual" ? " (run now)" : ""}:{" "}
                      {last.status === "done" ? usd(last.costUsd) : last.status === "skipped_limit" ? "skipped, monthly limit reached" : "didn't finish"}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <select
                  aria-label={`${JOB_TEXT[job].title} frequency`}
                  value={frequency}
                  disabled={!settings || readOnly}
                  onChange={(e) => {
                    const nextFrequency = e.target.value as JobFrequency;
                    onFrequencyChange(column, nextFrequency);
                    // Whoever turns the digest on gets it; everyone else opts in themselves.
                    if (job === "digest" && frequency === "off" && nextFrequency !== "off" && !imSubscribed) void setSubscribed(true);
                  }}
                  className="h-8 rounded-md border border-border bg-white px-2 text-[13px] disabled:opacity-60"
                >
                  {JOB_FREQUENCIES.map((f) => (
                    <option key={f} value={f}>
                      {FREQUENCY_LABELS[f]}
                    </option>
                  ))}
                </select>
                {job === "digest" && recipients && (
                  <label className="flex cursor-pointer items-center gap-1.5 text-[12.5px] text-[#374151]">
                    <input type="checkbox" checked={imSubscribed} disabled={subscribing} onChange={(e) => void setSubscribed(e.target.checked)} />
                    Send it to me
                  </label>
                )}
                {!readOnly && (
                  <Button variant="ghost" size="sm" disabled={running !== null} onClick={() => runNow(job)} title="Run once now; the schedule doesn't change">
                    {running === job ? "Running…" : "Run now"}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="m-0 mt-1 text-[11.5px] leading-[1.5] text-muted-foreground">
        Costs are estimates from token use plus about 5 cents for each run&apos;s web searches. &quot;Run now&quot; counts toward the monthly total but
        isn&apos;t stopped by the limit.
      </p>
    </div>
  );
}
