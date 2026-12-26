-- Methodology steps now match the left nav (src/lib/step-tracker.ts), and each step's done/not
-- done is reported on its own instead of only as a count.
--
--  * compute_step_status(project) returns {focal_question, knowledge, signals, matrix, futures,
--    monitoring, strategy} as booleans. Home used to light steps 1..N from the count alone, so a
--    project with a strategy but no implications showed the wrong steps as done.
--  * Seven steps instead of nine: the two Futures conditions (4 plausible scenarios, 4
--    narratives) are one step, and Implications is gone — nothing in the app creates
--    implications any more, so that step could never be completed.
--  * compute_steps_complete(project) is now the number of those seven that are done (0–7).
--    list_projects_with_progress and the admin console call it, so they pick this up as is.
--
-- Every condition is copied unchanged from 0047_step8_gate_tracked_events.sql.
--
-- Safe to re-run.

create or replace function public.compute_step_status(p_project_id uuid)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'focal_question',
      coalesce((select coalesce(nullif(refined_focal_question, ''), focal_question) from public.projects where id = p_project_id), '') <> '',
    'knowledge',
      (select count(*) from public.insights where project_id = p_project_id) >= 1,
    'signals',
      (select count(*) from public.signals where project_id = p_project_id) >= 4,
    'matrix',
      exists (
        select 1 from public.axes
        where project_id = p_project_id and independence_state in ('independent', 'correlated')
      ),
    'futures',
      (select count(*) from public.scenarios where project_id = p_project_id and plausible) = 4
      and (select count(*) from public.scenarios where project_id = p_project_id and narrative is not null) = 4,
    'monitoring',
      (select count(distinct event_id) from public.event_scenario_links where project_id = p_project_id) >= 12,
    'strategy',
      (select count(*) from public.strategic_options where project_id = p_project_id) >= 3
  );
$$;

create or replace function public.compute_steps_complete(p_project_id uuid)
returns int
language sql
stable
as $$
  select count(*)::int
  from jsonb_each(public.compute_step_status(p_project_id))
  where value = 'true'::jsonb;
$$;
