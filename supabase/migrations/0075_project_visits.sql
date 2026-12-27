-- When each person last opened each project's Home (2026-12-27, beta feedback "a Since you were
-- last here panel"). previous_seen_at is the visit before the current sitting: Home compares
-- against it, so reloading during one sitting doesn't wipe the panel (visitWindow, next-step.ts).
--
-- Private to each person: you only read and write your own rows.
--
-- Safe to re-run.

create table if not exists public.project_visits (
  project_id uuid not null references public.projects(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  previous_seen_at timestamptz,
  primary key (project_id, profile_id)
);

alter table public.project_visits enable row level security;

drop policy if exists "own visits" on public.project_visits;
create policy "own visits" on public.project_visits
  for all to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid() and project_id in (select id from public.projects where org_id = public.current_org_id()));
