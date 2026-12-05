-- Matrix force-qualification gate, Phase 1 — the cached verdict on whether each force is
-- actually shaped like a driving force.
--
-- Schwartz's step 4 ranks FORCES: persistent variables that can resolve more than one way over
-- the horizon. A single occurrence is evidence FOR a force, not a force itself. This codebase
-- already says so in three places (force-writing-rules.ts's FORCE_FRAMING_RULES,
-- ai-signals-sharpen.ts's force/event/ambiguous verdict, poles.ts's pole test) and none of them
-- was reachable from the Matrix, which is where the judgment actually gets made.
--
-- One row per force holds that verdict so the model runs once per force rather than once per
-- render. The deterministic layer (lib/force-shape.ts) needs no model call at all and is
-- recorded here with source='rules'.
--
-- Staleness is tracked by storing the exact title/poles the verdict was formed against rather
-- than a hash: the client already holds the current wording, so a plain string comparison tells
-- it the check is stale with no crypto and nothing to keep in sync. Editing a force therefore
-- re-opens its own question automatically.
--
-- Written to be safe to re-run, same as 0054 — migrations here are applied by hand.

create table if not exists public.force_checks (
  project_id uuid not null references public.projects(id) on delete cascade,
  signal_id uuid not null references public.signals(id) on delete cascade,

  verdict text not null check (verdict in ('force', 'event', 'ambiguous')),
  -- 'rules' = decided by lib/force-shape.ts without a model call; 'ai' = a judgment call.
  -- Kept apart because the UI is entitled to be blunter about a mechanical fault than about an
  -- opinion, and because it makes a surprising verdict traceable to the layer that produced it.
  source text not null check (source in ('rules', 'ai')),
  reason text not null,

  -- The reframe offered to the user, when one could be formed. Null for a verdict of 'force',
  -- and null when the model's own proposal failed the same shape test it was asked to satisfy —
  -- a bad suggestion is worse than none, so the verdict is kept and the proposal dropped.
  proposed_title text,
  proposed_pole_a text,
  proposed_pole_b text,

  -- Set when this isn't a new force at all but evidence for one the project already has. The
  -- honest answer there is to fold it in rather than reword it, which is a bigger operation
  -- than a rename (relinking events, retiring the signal), so Phase 1 only says so.
  evidence_for text,

  -- The wording this verdict was formed against. Differs from the signal's current wording =>
  -- stale => re-run.
  checked_title text not null,
  checked_pole_a text not null default '',
  checked_pole_b text not null default '',

  -- "Keep as is". Survives reselecting the force, but not editing it: an edit changes
  -- checked_title/poles, which writes a fresh row with dismissed_at null.
  dismissed_at timestamptz,
  checked_at timestamptz not null default now(),

  primary key (project_id, signal_id)
);
create index if not exists force_checks_project_id_idx on public.force_checks(project_id);

alter table public.force_checks enable row level security;

-- Mirrors EXACTLY the predicate on signals/matrix_placements (0003_rls.sql, 0039) — never
-- `using (true)`. Dropped first because Postgres has no "create policy if not exists"; RLS stays
-- enabled across the pair, so there is no window where the table is readable without it.
drop policy if exists "manage rows in own org's projects" on public.force_checks;
create policy "manage rows in own org's projects" on public.force_checks
  for all
  using (project_id in (select id from public.projects where org_id = public.current_org_id()))
  with check (project_id in (select id from public.projects where org_id = public.current_org_id()));

-- Streams to every open tab the same way placements/axes/headlines/choices already do. Realtime
-- membership is normally set on the live database here rather than in a migration (see
-- 0041_matrix_v2_realtime.sql), so this is safe to run where it's already enabled.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'force_checks'
     )
  then
    alter publication supabase_realtime add table public.force_checks;
  end if;
end
$$;
