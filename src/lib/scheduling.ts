// Scheduled AI jobs: how often each runs and when it's due (0067_scheduled_job_frequencies.sql).
// Plain module, safe on client and server: Settings › AI Analyst shows "Next run" from it and the
// cron routes decide what to run with it.
//
// Every job runs on Sunday evening, UTC — weekly every Sunday; monthly, quarterly and yearly on
// the first Sunday of the month, of Jan/Apr/Jul/Oct, and of January. vercel.json wakes each job
// at JOB_RUN_HOUR_UTC on Sundays, staggered so each can use the one before it: the news feed,
// then the two scans, then the digest email summarising the fresh results.

export const JOB_FREQUENCIES = ["off", "weekly", "monthly", "quarterly", "yearly"] as const;
export type JobFrequency = (typeof JOB_FREQUENCIES)[number];

export const SCHEDULED_JOBS = ["news_feed", "decision_scan", "indicator_monitoring", "digest"] as const;
export type ScheduledJob = (typeof SCHEDULED_JOBS)[number];

/** The project_ai_settings column holding each job's frequency. */
export const FREQUENCY_COLUMN = {
  news_feed: "news_feed_frequency",
  decision_scan: "decision_scan_frequency",
  indicator_monitoring: "indicator_monitoring_frequency",
  digest: "digest_frequency",
} as const satisfies Record<ScheduledJob, string>;

/** Must match vercel.json. An hour apart: on some Vercel plans a cron fires anywhere within its hour. */
export const JOB_RUN_TIME_UTC: Record<ScheduledJob, { hour: number; minute: number }> = {
  news_feed: { hour: 19, minute: 0 },
  decision_scan: { hour: 20, minute: 0 },
  indicator_monitoring: { hour: 21, minute: 0 },
  digest: { hour: 22, minute: 0 },
};

export const FREQUENCY_LABELS: Record<JobFrequency, string> = {
  off: "Off",
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
};

/** How far back a run's news search looks: the period since the previous run. */
export const LOOKBACK_LABELS: Record<Exclude<JobFrequency, "off">, string> = {
  weekly: "the past 7 days",
  monthly: "the past month",
  quarterly: "the past 3 months",
  yearly: "the past 12 months",
};

/** Average runs per month, for the monthly cost estimate. */
export const RUNS_PER_MONTH: Record<JobFrequency, number> = { off: 0, weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };

/** Typical cost of one run, used until a project has run the job itself. */
export const TYPICAL_RUN_COST_USD: Record<ScheduledJob, number> = {
  news_feed: 0.1,
  decision_scan: 0.2,
  indicator_monitoring: 0.15,
  digest: 0.02, // a short AI summary of the period's new signals
};

/** Rough fee for the web searches one news search may make (up to 5, about $0.01 each). */
export const WEB_SEARCH_ALLOWANCE_USD = 0.05;

export function isJobFrequency(v: unknown): v is JobFrequency {
  return typeof v === "string" && (JOB_FREQUENCIES as readonly string[]).includes(v);
}

/** Whether a job with this frequency runs on this (UTC) day. */
export function isDueOn(frequency: JobFrequency, day: Date): boolean {
  if (frequency === "off" || day.getUTCDay() !== 0) return false;
  const firstSunday = day.getUTCDate() <= 7;
  const month = day.getUTCMonth();
  switch (frequency) {
    case "weekly":
      return true;
    case "monthly":
      return firstSunday;
    case "quarterly":
      return firstSunday && month % 3 === 0;
    case "yearly":
      return firstSunday && month === 0;
  }
}

/** The next time the job runs, strictly after `from`; null when it's off. */
export function nextRunAt(job: ScheduledJob, frequency: JobFrequency, from: Date = new Date()): Date | null {
  if (frequency === "off") return null;
  const { hour, minute } = JOB_RUN_TIME_UTC[job];
  for (let i = 0; i <= 400; i++) {
    const day = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + i, hour, minute));
    if (day > from && isDueOn(frequency, day)) return day;
  }
  return null;
}

/** A scheduled run that already happened this recently is not repeated (a retried cron, say). */
export const RERUN_GUARD_MS = 6 * 24 * 60 * 60 * 1000;

/** The UTC calendar month a time falls in, as its first moment, for the monthly limit. */
export function monthStartUtc(d: Date = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}
