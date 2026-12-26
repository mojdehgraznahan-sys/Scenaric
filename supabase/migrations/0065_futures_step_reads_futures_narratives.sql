-- Fix: the Futures step (Home tracker, 0062) could never be ticked for projects built with the
-- current Futures page. It counted scenarios.narrative, which only the retired Narrative page
-- wrote; the Futures page saves narratives in scenario_narratives (0052).
--
-- Futures is now done when the project's current scenarios — not archived, and on the active
-- axes — number 4, all 4 are plausible, and all 4 have a narrative, from the Futures page or,
-- for older projects, the old Narrative page. Every other step is unchanged from 0062.
--
-- Safe to re-run.

create or replace function public.compute_step_status(p_project_id uuid)
returns jsonb
language sql
stable
as $$
  with current_scenarios as (
    select s.id, s.plausible, s.narrative
    from public.scenarios s
    left join public.axes a on a.id = s.axes_id
    where s.project_id = p_project_id
      and not s.is_archived
      and (s.axes_id is null or a.is_active)
  )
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
      (select count(*) from current_scenarios) = 4
      and (select count(*) from current_scenarios where plausible) = 4
      and (
        select count(*) from current_scenarios cs
        where cs.narrative is not null
           or exists (select 1 from public.scenario_narratives n where n.scenario_id = cs.id)
      ) = 4,
    'monitoring',
      (select count(distinct event_id) from public.event_scenario_links where project_id = p_project_id) >= 12,
    'strategy',
      (select count(*) from public.strategic_options where project_id = p_project_id) >= 3
  );
$$;
