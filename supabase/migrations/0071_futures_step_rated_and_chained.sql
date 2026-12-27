-- The Futures step on Home now reflects the work the Futures and Storyline pages ask for
-- (2026-12-26). It never ticked for a project whose four futures were written, rated and walked
-- back, because it required all four scenarios to be marked plausible: the AI can flag one
-- combination of the two forces as implausible when it writes the futures, that flag isn't shown
-- anywhere on the Futures page, and the step could then never complete short of rebuilding. It
-- also ignored rating and chains entirely.
--
-- Futures is now done when the project's current futures (not archived, on the active axes):
--   * number 4,
--   * all 4 are written (a postcard from the Futures page, or a narrative — older projects),
--   * all 4 are rated by the team (scenario_ratings.desirability), and
--   * at least one has its chain walked back on the Storyline (chain_events).
-- Plausibility no longer gates the step.
--
-- Every other step is unchanged from 0065. Safe to re-run.

create or replace function public.compute_step_status(p_project_id uuid)
returns jsonb
language sql
stable
as $$
  with current_scenarios as (
    select s.id, s.narrative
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
      and (
        select count(*) from current_scenarios cs
        where cs.narrative is not null
           or exists (select 1 from public.scenario_postcards p where p.scenario_id = cs.id)
           or exists (select 1 from public.scenario_narratives n where n.scenario_id = cs.id)
      ) = 4
      and (
        select count(*) from current_scenarios cs
        where exists (select 1 from public.scenario_ratings r where r.scenario_id = cs.id and r.desirability is not null)
      ) = 4
      and exists (
        select 1 from public.chain_events ce
        where ce.scenario_id in (select id from current_scenarios)
      ),
    'monitoring',
      (select count(distinct event_id) from public.event_scenario_links where project_id = p_project_id) >= 12,
    'strategy',
      (select count(*) from public.strategic_options where project_id = p_project_id) >= 3
  );
$$;
