-- Matrix Phase 4 (design/parked_work_2026-12-23/README.md §3): the two ranking questions, worded
-- for each force. One cached pair per force, drafted from the force's two ends, its linked
-- events and the project's active strategic choices.
--
-- Same caching scheme as force_checks (0055): the row stores the WORDING it was drafted against
-- (title, poles, active choice titles), not a hash, so the app can tell a stale draft from a
-- fresh one and re-draft only after a real edit. A missing or stale row means the Matrix shows
-- its generic v3 wording — the page never waits on this.
--
-- Safe to re-run.

create table if not exists public.ranking_questions (
  project_id uuid not null references public.projects(id) on delete cascade,
  signal_id uuid not null references public.signals(id) on delete cascade,
  q1 text not null check (char_length(q1) between 10 and 160),
  q2 text not null check (char_length(q2) between 10 and 160),
  checked_title text not null,
  checked_pole_a text not null default '',
  checked_pole_b text not null default '',
  checked_choices text[] not null default '{}',
  drafted_at timestamptz not null default now(),
  primary key (project_id, signal_id)
);
create index if not exists ranking_questions_project_id_idx on public.ranking_questions(project_id);

alter table public.ranking_questions enable row level security;

drop policy if exists "manage rows in own org's projects" on public.ranking_questions;
create policy "manage rows in own org's projects" on public.ranking_questions
  for all
  using (project_id in (select id from public.projects where org_id = public.current_org_id()))
  with check (project_id in (select id from public.projects where org_id = public.current_org_id()));

-- Viewers read, never write (0057's convention for every org-scoped table).
drop policy if exists "writers only: insert" on public.ranking_questions;
drop policy if exists "writers only: update" on public.ranking_questions;
drop policy if exists "writers only: delete" on public.ranking_questions;
create policy "writers only: insert" on public.ranking_questions as restrictive for insert to authenticated
  with check (public.can_write());
create policy "writers only: update" on public.ranking_questions as restrictive for update to authenticated
  using (public.can_write()) with check (public.can_write());
create policy "writers only: delete" on public.ranking_questions as restrictive for delete to authenticated
  using (public.can_write());
