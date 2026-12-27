-- Monitoring tracks each future's chain by default (2026-12-26).
--
-- Every event in a future's chain (Storyline "walk back", chain_events) becomes a real event,
-- tracked against THAT future only (event_scenario_links), via chain_events.promoted_event_id
-- (0052 added the column; nothing filled it until now). See src/lib/chain-monitoring.ts.
--
-- events.created_via = 'chain' marks those events, so that when an event is removed from a chain
-- (its chain_events row deleted), its real event can still be found: it stops being tracked for
-- that future but is kept, with its likelihood history. Signals' inbox leaves these out — they
-- belong to a future's chain, not to a force.
--
-- Until this runs, the app's chain sync fails quietly (logged), and nothing else changes.
-- Safe to re-run.

alter table public.events
  drop constraint if exists events_created_via_check;
alter table public.events
  add constraint events_created_via_check check (created_via in ('manual', 'news_match', 'ai', 'insight', 'chain'));
