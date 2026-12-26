-- AI usage per workspace (Settings › Billing).
--
--  * ai_runs.org_id: the workspace every AI call belongs to. Set by runStructured (client.ts)
--    from the project, or from the signed-in user's workspace for calls made before a project
--    exists (onboarding). Existing rows are filled in from their project below.
--  * Deleting a project no longer deletes its AI usage: ai_runs.project_id now becomes null
--    instead (it used to cascade), so a workspace's usage totals never shrink.
--  * workspace_ai_usage(): the signed-in user's workspace usage, by project and month.
--    security definer so it can include calls with no project (RLS on ai_runs only shows rows
--    of the caller's projects), but it only ever reads the caller's own workspace.
--
-- Safe to re-run.

alter table public.ai_runs add column if not exists org_id uuid references public.orgs(id) on delete cascade;
create index if not exists ai_runs_org_id_created_at_idx on public.ai_runs(org_id, created_at);

update public.ai_runs r
set org_id = p.org_id
from public.projects p
where r.project_id = p.id and r.org_id is null;

alter table public.ai_runs drop constraint if exists ai_runs_project_id_fkey;
alter table public.ai_runs
  add constraint ai_runs_project_id_fkey foreign key (project_id) references public.projects(id) on delete set null;

create or replace function public.workspace_ai_usage()
returns table (
  project_id uuid,
  project_name text,
  month date,
  call_count bigint,
  input_tokens bigint,
  output_tokens bigint,
  cache_creation_input_tokens bigint,
  cache_read_input_tokens bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    r.project_id,
    p.name as project_name,
    date_trunc('month', r.created_at)::date as month,
    count(*) as call_count,
    coalesce(sum(r.input_tokens), 0) as input_tokens,
    coalesce(sum(r.output_tokens), 0) as output_tokens,
    coalesce(sum(r.cache_creation_input_tokens), 0) as cache_creation_input_tokens,
    coalesce(sum(r.cache_read_input_tokens), 0) as cache_read_input_tokens
  from public.ai_runs r
  left join public.projects p on p.id = r.project_id
  where r.org_id = public.current_org_id()
  group by r.project_id, p.name, date_trunc('month', r.created_at)
$$;

revoke execute on function public.workspace_ai_usage() from public, anon;
grant execute on function public.workspace_ai_usage() to authenticated;
