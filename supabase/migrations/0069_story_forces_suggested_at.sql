-- When the team's story was last turned into suggested forces (2026-12-26).
--
-- Settings › Project and Signals offer "Find what could shape my future" when the story has
-- changed since forces were last suggested from it (project_narratives.updated_at is newer than
-- forces_suggested_at), or was never used. suggestForces (ai-suggest-forces.ts) stamps this on
-- every successful run — including one that finds nothing new, which leaves no force_proposals
-- row behind, so the proposals can't stand in for it.
--
-- Backfill: the last time forces were suggested for the project (its newest force_proposals row
-- from the story/KB/wider-view suggestion), so existing projects only see the prompt when their
-- story really is newer than that.
--
-- The app reads this column defensively: until this migration runs, the prompts simply don't
-- appear. Safe to re-run.

alter table public.project_narratives
  add column if not exists forces_suggested_at timestamptz;

update public.project_narratives n
set forces_suggested_at = p.last_at
from (
  select project_id, max(created_at) as last_at
  from public.force_proposals
  where source in ('story', 'knowledge_base', 'wider_view')
  group by project_id
) p
where p.project_id = n.project_id
  and n.forces_suggested_at is null;
