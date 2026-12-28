-- Fix (2026-12-28): the sample project showed up in every user's own project list.
-- list_projects_with_progress (0005) had no workspace filter of its own: it relied on RLS, and
-- 0077's read-only "read the sample project" policy made the sample visible to everyone. The
-- list now names the workspace explicitly. The sample is still reachable through
-- sample_project_id() and its own card on All Projects.
--
-- Same columns and order as 0005; only the where clause is new. Safe to re-run.

create or replace function public.list_projects_with_progress()
returns table (
  id uuid,
  org_id uuid,
  name text,
  focal_question text,
  refined_focal_question text,
  horizon text,
  industry text,
  summary text,
  steps_complete int,
  archived boolean,
  created_by uuid,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
as $$
  select
    p.id, p.org_id, p.name, p.focal_question, p.refined_focal_question,
    p.horizon, p.industry, p.summary,
    public.compute_steps_complete(p.id) as steps_complete,
    p.archived, p.created_by, p.created_at, p.updated_at
  from public.projects p
  where p.org_id = public.current_org_id()
  order by p.updated_at desc;
$$;
