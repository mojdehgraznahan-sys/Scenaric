-- Suggested signals can rest on industry research (2027-01-01, design/2027-01-01-signals-events-flow
-- Phase 2).
--
-- suggestForces (ai-suggest-forces.ts) now reads the project's latest industry research findings
-- alongside the team's story and Knowledge Base. A signal drawn from a finding is stored with
-- source 'research' and carries that finding's link, so the card can say "From research" and
-- show where it came from. Suggested events needed no change: event_proposals already has the
-- 'source' basis and citation columns.
--
-- The app works before this runs: research-based signal suggestions are simply left out until
-- it does. Safe to re-run.

alter table public.force_proposals drop constraint if exists force_proposals_source_check;
alter table public.force_proposals
  add constraint force_proposals_source_check
  check (source in ('inbox', 'knowledge_base', 'story', 'wider_view', 'research'));

alter table public.force_proposals
  add column if not exists citation_title text,
  add column if not exists citation_url text;
