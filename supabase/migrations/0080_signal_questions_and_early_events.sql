-- Lead with events (2027-01-01, design/2027-01-01-signals-events-flow Phase 3).
--
-- 1. Every signal can be worded as a plain question whose two answers are its two ends
--    ("Will customers pay more for speed, or less?"). People new to the method judge a question
--    more easily than a variable. Nullable: older signals keep their title until someone asks
--    for the wording, and editing a signal's title or ends clears it (it no longer matches).
-- 2. Suggested signals get their events drafted BEFORE the user reviews them, so the review
--    screen shows concrete things that could happen under each answer. An event suggestion can
--    now belong to a suggested signal (force_proposal_id) instead of a real one (signal_id);
--    keeping the signal moves its event suggestions onto it.
--    events_drafted_at records that drafting ran, even when it found nothing, so it isn't redone.
--
-- The app reads all of this defensively: before this runs, signals show their titles and
-- events are drafted after a signal is kept, as before. Safe to re-run.

alter table public.signals add column if not exists question text;

alter table public.force_proposals
  add column if not exists question text,
  add column if not exists events_drafted_at timestamptz;

alter table public.event_proposals
  add column if not exists force_proposal_id uuid references public.force_proposals(id) on delete cascade;
alter table public.event_proposals alter column signal_id drop not null;
alter table public.event_proposals drop constraint if exists event_proposals_owner_check;
alter table public.event_proposals
  add constraint event_proposals_owner_check check (signal_id is not null or force_proposal_id is not null);
create index if not exists event_proposals_force_proposal_idx
  on public.event_proposals(force_proposal_id) where force_proposal_id is not null;
