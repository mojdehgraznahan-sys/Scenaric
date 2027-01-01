-- The walk back builds on the evidence (2027-01-01, design/2027-01-01-signals-events-flow Phase 4).
--
-- A future's chain now reuses the events the team already kept on Signals for that future's two
-- axis ends, and the AI adds new steps around them, including up to two "imagined" steps nobody
-- on the team wrote down. basis says which kind each step is, so the chain can label it:
--   'evidence' — an event from Signals, linked (chain_events.promoted_event_id), never reworded
--   'new'      — a step the AI added to complete the path
--   'imagined' — a development nobody on the team wrote down, with a real precedent (analog)
-- Null for steps made before this, and for steps the user adds by hand.
--
-- Set by generateChain after save_chain returns, so save_chain itself doesn't change; later
-- saves update steps by id and leave this column alone. The app works before this runs: chains
-- still reuse Signals events, just without the labels. Safe to re-run.

alter table public.chain_events
  add column if not exists basis text check (basis in ('evidence', 'new', 'imagined'));
