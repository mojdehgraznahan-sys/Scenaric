-- Digest email recipients become opt-in per person (2026-12-27, beta feedback). Until now the
-- digest went to every member of the workspace. Now it goes only to the people listed here for
-- that project: each member ticks "Send it to me" in Settings › AI Analyst, and whoever turns
-- the digest on is added automatically.
--
-- Backfill: projects that already have the digest on keep today's recipients (every current
-- member of the workspace), so nobody stops getting it without being told; each person can now
-- see the list and take themselves off.
--
-- Safe to re-run.

create table if not exists public.digest_recipients (
  project_id uuid not null references public.projects(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, profile_id)
);

alter table public.digest_recipients enable row level security;

drop policy if exists "read recipients in own org's projects" on public.digest_recipients;
create policy "read recipients in own org's projects" on public.digest_recipients
  for select to authenticated
  using (project_id in (select id from public.projects where org_id = public.current_org_id()));

-- People add and remove only themselves.
drop policy if exists "add yourself in own org's projects" on public.digest_recipients;
create policy "add yourself in own org's projects" on public.digest_recipients
  for insert to authenticated
  with check (profile_id = auth.uid() and project_id in (select id from public.projects where org_id = public.current_org_id()));

drop policy if exists "remove yourself" on public.digest_recipients;
create policy "remove yourself" on public.digest_recipients
  for delete to authenticated
  using (profile_id = auth.uid());

insert into public.digest_recipients (project_id, profile_id)
select s.project_id, p.id
from public.project_ai_settings s
join public.projects pr on pr.id = s.project_id
join public.profiles p on p.org_id = pr.org_id
where s.digest_frequency <> 'off'
on conflict do nothing;
