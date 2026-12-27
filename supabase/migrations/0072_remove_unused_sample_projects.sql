-- Remove the leftover "APAC Expansion 2030" sample projects.
--
-- Until 0066, every new sign-up got this project automatically (0002, 0057 and 0060 inserted it
-- in handle_new_user). 0066 stopped that but left the existing copies in place, so every beta
-- workspace still shows it.
--
-- This deletes a copy only when it is clearly the untouched sample:
--   * the name AND focal question are exactly what sign-up inserted, and
--   * nobody has added any work to it (no forces, events, axes, futures, onboarding answers,
--     narrative, sources, interviews, insights, choices, initiatives, indicators or target).
-- A sample someone actually built on is kept. Child rows cascade (ai_runs keep their usage
-- history with project_id set to null).
--
-- Safe to re-run.

with sample as (
  select p.id
  from public.projects p
  where p.name = 'APAC Expansion 2030'
    and p.focal_question = 'How should we approach SEA market entry given geopolitical uncertainty over the next 5-10 years?'
    and not exists (select 1 from public.signals t where t.project_id = p.id)
    and not exists (select 1 from public.events t where t.project_id = p.id)
    and not exists (select 1 from public.axes t where t.project_id = p.id)
    and not exists (select 1 from public.scenarios t where t.project_id = p.id)
    and not exists (select 1 from public.onboarding_answers t where t.project_id = p.id)
    and not exists (select 1 from public.project_narratives t where t.project_id = p.id)
    and not exists (select 1 from public.sources t where t.project_id = p.id)
    and not exists (select 1 from public.interviews t where t.project_id = p.id)
    and not exists (select 1 from public.insights t where t.project_id = p.id)
    and not exists (select 1 from public.strategic_choices t where t.project_id = p.id)
    and not exists (select 1 from public.initiatives t where t.project_id = p.id)
    and not exists (select 1 from public.indicators t where t.project_id = p.id)
    and not exists (select 1 from public.strategy_targets t where t.project_id = p.id)
)
delete from public.projects p
using sample
where p.id = sample.id;
