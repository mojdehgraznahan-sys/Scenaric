-- The sample project (2026-12-28, beta feedback): one complete, read-only project, Kettlebrook
-- Coffee, that every signed-in user can open, and copy into their own workspace to edit.
--
--  * orgs.is_sample marks the system workspace that holds it. The app fills it from
--    src/lib/sample/kettlebrook.ts (Admin › "Create / refresh the sample project").
--  * public.sample_project_id() returns its project. Every table with a project_id gets one
--    more SELECT policy for it, so any signed-in user can READ the sample. No write policy is
--    added: writes still need your own workspace, so the database keeps it read-only.
--  * The sample workspace is left out of Admin's workspace list (admin_list_orgs).
--
-- Safe to re-run.

alter table public.orgs add column if not exists is_sample boolean not null default false;

create or replace function public.sample_project_id()
returns uuid
language sql
stable
security definer set search_path = public
as $$
  select p.id
  from public.projects p
  join public.orgs o on o.id = p.org_id
  where o.is_sample and not p.archived
  order by p.created_at desc
  limit 1;
$$;

revoke execute on function public.sample_project_id() from public, anon;
grant execute on function public.sample_project_id() to authenticated;

-- The sample project row itself.
drop policy if exists "read the sample project" on public.projects;
create policy "read the sample project" on public.projects
  for select to authenticated using (id = public.sample_project_id());

-- Every project table: one extra read-only policy for the sample's rows.
do $$
declare
  t record;
begin
  for t in
    select c.table_name
    from information_schema.columns c
    join pg_class k on k.relname = c.table_name and k.relkind = 'r'
    join pg_namespace n on n.oid = k.relnamespace and n.nspname = 'public'
    where c.table_schema = 'public'
      and c.column_name = 'project_id'
      and k.relrowsecurity
  loop
    execute format('drop policy if exists "read the sample project" on public.%I', t.table_name);
    execute format(
      'create policy "read the sample project" on public.%I for select to authenticated using (project_id = public.sample_project_id())',
      t.table_name
    );
  end loop;
end
$$;

-- Admin's workspace list leaves the sample workspace out. Same as 0057 except the where clause.
create or replace function public.admin_list_orgs()
returns table (
  org_id uuid,
  org_name text,
  plan text,
  created_at timestamptz,
  members jsonb,
  pending_invites int,
  projects jsonb,
  last_activity timestamptz
)
language plpgsql
stable
security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.is_super_admin() then
    raise exception 'forbidden';
  end if;

  return query
  select
    o.id,
    o.name,
    o.plan,
    o.created_at,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'email', p.email, 'role', p.role) order by p.created_at)
      from public.profiles p where p.org_id = o.id
    ), '[]'::jsonb),
    (select count(*)::int from public.org_invites i
       where i.org_id = o.id and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pr.id,
        'name', pr.name,
        'steps_complete', public.compute_steps_complete(pr.id),
        'archived', pr.archived,
        'updated_at', pr.updated_at
      ) order by pr.updated_at desc)
      from public.projects pr where pr.org_id = o.id
    ), '[]'::jsonb),
    greatest(
      o.created_at,
      (select max(pr.updated_at) from public.projects pr where pr.org_id = o.id),
      (select max(r.created_at) from public.ai_runs r join public.projects pr on pr.id = r.project_id where pr.org_id = o.id)
    )
  from public.orgs o
  where not o.is_sample
  order by 8 desc nulls last;
end;
$$;
