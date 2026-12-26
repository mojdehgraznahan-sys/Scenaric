-- How often each scheduled AI job runs, per project, and a monthly limit on what they spend
-- (Settings › AI Analyst, Settings › Billing). src/lib/scheduling.ts holds the matching rules.
--
--  * Four jobs, each Off / Weekly / Monthly / Quarterly / Yearly. Everything runs on Sunday
--    evening (UTC); monthly, quarterly and yearly on the first Sunday of the month, of Jan/Apr/
--    Jul/Oct, and of January. There is no Daily any more.
--  * Existing switches carry over: on → Weekly, off → Off. The old boolean columns stay in the
--    table, unused, so nothing reading them breaks; they can be dropped later.
--  * scheduled_job_runs: one row per job run (scheduled or "Run now"), with what it cost. It
--    gives "Last run", the per-run estimate, guards against a job running twice in a week, and
--    adds up the month's spend for the limit.
--  * orgs.scheduled_ai_monthly_limit_usd: what scheduled jobs may spend per workspace per
--    month (default $5). Owners can change it (0057's "owners update own org" policy). Once
--    reached, scheduled runs are skipped until next month; "Run now" still works.
--
-- Safe to re-run.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'job_frequency') then
    create type public.job_frequency as enum ('off', 'weekly', 'monthly', 'quarterly', 'yearly');
  end if;
end;
$$;

alter table public.project_ai_settings
  add column if not exists news_feed_frequency public.job_frequency not null default 'off',
  add column if not exists decision_scan_frequency public.job_frequency not null default 'off',
  add column if not exists indicator_monitoring_frequency public.job_frequency not null default 'off',
  add column if not exists digest_frequency public.job_frequency not null default 'off';

-- Carry the old on/off switches over, once (only while every frequency is still 'off').
update public.project_ai_settings
set news_feed_frequency = case when suggest_from_news_feeds then 'weekly'::public.job_frequency else 'off' end,
    decision_scan_frequency = case when daily_decision_scan then 'weekly'::public.job_frequency else 'off' end,
    indicator_monitoring_frequency = case when daily_indicator_monitoring then 'weekly'::public.job_frequency else 'off' end,
    digest_frequency = case when weekly_digest then 'weekly'::public.job_frequency else 'off' end
where news_feed_frequency = 'off'
  and decision_scan_frequency = 'off'
  and indicator_monitoring_frequency = 'off'
  and digest_frequency = 'off'
  and (suggest_from_news_feeds or daily_decision_scan or daily_indicator_monitoring or weekly_digest);

alter table public.orgs
  add column if not exists scheduled_ai_monthly_limit_usd numeric(10, 2) not null default 5
    check (scheduled_ai_monthly_limit_usd >= 0);

create table if not exists public.scheduled_job_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  org_id uuid not null references public.orgs(id) on delete cascade,
  job text not null check (job in ('news_feed', 'decision_scan', 'indicator_monitoring', 'digest')),
  trigger text not null check (trigger in ('schedule', 'manual')),
  status text not null check (status in ('done', 'failed', 'skipped_limit')),
  error text,
  batch_id uuid,
  cost_usd numeric(10, 4) not null default 0,
  ran_at timestamptz not null default now()
);
create index if not exists scheduled_job_runs_project_job_idx on public.scheduled_job_runs(project_id, job, ran_at desc);
create index if not exists scheduled_job_runs_org_month_idx on public.scheduled_job_runs(org_id, ran_at);

alter table public.scheduled_job_runs enable row level security;
-- Members can see their own workspace's runs; only the server (service role) writes them.
drop policy if exists "read own org's job runs" on public.scheduled_job_runs;
create policy "read own org's job runs" on public.scheduled_job_runs
  for select to authenticated using (org_id = public.current_org_id());
