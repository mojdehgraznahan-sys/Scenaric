-- Per-project off switches for the two daily scans that had none.
--
-- vercel.json schedules four crons. Two of them already honour a per-project setting
-- (news-feed → suggest_from_news_feeds, weekly-digest → weekly_digest). The other two,
-- indicators-monitor and decision-scan, ran for EVERY non-archived project every morning with
-- no way to stop them short of editing vercel.json, and both make model calls per project —
-- which is where the production token spend was going.
--
-- Both default to OFF, unlike the two existing gates. The point of the switch is that nothing
-- scheduled costs anything until a project explicitly asks for it, and defaulting these to on
-- would reproduce the problem for every project created from here. Existing projects stop
-- scanning the next morning; turning a project back on is one toggle in Settings → AI Analyst.
--
-- The cron entries deliberately stay in vercel.json. They become a near no-op — one query
-- listing projects, then every project skipped, with no model call — which is what makes the
-- toggle mean something when someone switches it on. Removing the schedule instead would leave
-- a switch wired to nothing.
--
-- Note for readers of the gating code: callers test `!== true`, not `=== false`, so a project
-- with no project_ai_settings row at all (the common case — the row is lazily created on the
-- first PATCH) is OFF too. Same shape weekly-digest already uses; the opposite of
-- suggest_from_news_feeds, which tests `=== false` and therefore defaults on.
--
-- Written to be safe to re-run, same as 0054/0055 — migrations here are applied by hand.

alter table public.project_ai_settings
  -- Gates the indicators-monitor cron (indicators-monitoring.ts's
  -- runIndicatorMonitoringForAllProjects) per project.
  add column if not exists daily_indicator_monitoring boolean not null default false,
  -- Gates the decision-scan cron (decision-scan.ts's runDecisionScanForAllProjects) per
  -- project — the scan behind Monitoring's inbox and Home's "decisions waiting / last scan".
  add column if not exists daily_decision_scan boolean not null default false;
