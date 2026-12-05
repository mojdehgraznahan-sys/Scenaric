-- Matrix v3, "Choices at stake" (design/matrix_v3_handoff/CLAUDE_CODE_MATRIX_V3_PROMPTS.md,
-- Prompt 2). The impact question stops being "would your decision change?" — which assumed the
-- user already knew their decision — and becomes "which of these strategic choices would you
-- make differently?", ticked against an AI-drafted, user-editable list of the project's own
-- choices. The uncertainty question becomes a 5-step bet between the two poles' headline events.
--
-- New coordinate mappings (the standalone's mxImpactY / MX_BET_X are the spec; this file and
-- they must agree exactly):
--   y = 76 (0 choices) · 40 (1) · 30 (2) · 20 (3) · 12 (4+)
--   x = 16 (bet 1 or 5, settled) · 60 (bet 2 or 4) · 86 (bet 3, coin toss)
-- Quadrant rules are unchanged (y < 50 = high impact, x > 50 = uncertain), so
-- matrix_placements_v's derived `quadrant` needs no change: 76 stays bottom, 12/20/30/40 stay
-- top, 16 stays settled, 60/86 stay uncertain. set_axes, which filters on that derived
-- quadrant, is likewise untouched.
--
-- Legacy columns impact_answer/plausible are still written (derived server-side from the same
-- answers) so every existing reader keeps working unchanged.
--
-- Every statement below is written to be safe to re-run. Migrations in this project are applied
-- by hand against a live database rather than by a CLI that tracks which ones have run (see
-- 0041_matrix_v2_realtime.sql, emptied out because its contents had already been applied
-- directly), so a half-applied or twice-applied file is a normal thing to recover from, not an
-- error state. Re-running this file to completion is the supported way to do that.

create table if not exists public.strategic_choices (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  detail text check (char_length(detail) <= 120),
  position smallint not null default 0,
  source text not null default 'ai' check (source in ('ai', 'user')),
  -- Never hard-delete: matrix_placements.choice_ids references these ids, and a placement must
  -- stay readable ("3 of your choices") after a choice is removed from the active list.
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists strategic_choices_project_position_idx on public.strategic_choices(project_id, position);

-- draft-choices (Prompt 3) must be idempotent under concurrency: two tabs opening the Matrix at
-- once must not leave the project with 12 AI-drafted choices. The action takes a transaction-
-- scoped advisory lock and re-checks, but a partial unique index is the guard that holds even if
-- a future caller forgets to — at most one AI-drafted choice per (project, position) survives,
-- so a duplicate 6-row insert fails outright rather than doubling the list.
create unique index if not exists strategic_choices_one_ai_row_per_position
  on public.strategic_choices(project_id, position)
  where source = 'ai' and archived_at is null;

alter table public.matrix_placements
  -- null = never answered with the v3 question (star-rating or legacy-v2 placement);
  -- '{}' = answered, changes none of the project's choices.
  add column if not exists choice_ids uuid[],
  add column if not exists bet smallint check (bet between 1 and 5);

-- The one invariant a check constraint can't express: every ticked choice must belong to this
-- placement's own project and must still be active. Same "guard at the column level" pattern as
-- 0039's enforce_axis_headline_event and 0030's enforce_indicator_reading_grounding.
create or replace function public.enforce_matrix_placement_choices() returns trigger as $$
declare
  v_bad_count int;
begin
  if new.choice_ids is null or array_length(new.choice_ids, 1) is null then
    return new;
  end if;

  if exists (
    select 1 from unnest(new.choice_ids) as cid
    group by cid having count(*) > 1
  ) then
    raise exception 'matrix_placements: choice_ids contains duplicates';
  end if;

  select count(*) into v_bad_count
  from unnest(new.choice_ids) as cid
  where not exists (
    select 1 from public.strategic_choices sc
    where sc.id = cid and sc.project_id = new.project_id and sc.archived_at is null
  );
  if v_bad_count > 0 then
    raise exception 'matrix_placements: % choice id(s) are not active choices of project %', v_bad_count, new.project_id;
  end if;

  return new;
end;
$$ language plpgsql;

create or replace trigger matrix_placements_require_valid_choices
  before insert or update on public.matrix_placements
  for each row execute function public.enforce_matrix_placement_choices();

-- 0040's enforce_matrix_placement_mapping hard-codes the v2 coordinates (y in 18/38/72, x = 74
-- when plausible = 'both' else 24). v3's mapping produces neither — bet 2/4 in particular
-- derives plausible = 'both' with x = 60 — so without this rewrite EVERY v3 placement would be
-- rejected by the trigger that v2 installed to stop clients writing arbitrary coordinates. The
-- replacement keeps that guarantee for both generations: which mapping applies is decided by
-- choice_ids, the column that distinguishes a v3 answer from a v2 one.
create or replace function public.enforce_matrix_placement_mapping() returns trigger as $$
declare
  v_n int;
begin
  if not new.confirmed then
    return new;
  end if;

  if new.choice_ids is null then
    -- Legacy v2 placement: unchanged rules, so rows written before this migration (and the old
    -- place_force, which stays callable) keep validating exactly as they did.
    if new.y is distinct from (case new.impact_answer when 'completely' then 18 when 'somewhat' then 38 when 'no' then 72 end) then
      raise exception 'matrix_placements: confirmed y (%) does not match mxPlace(%) for impact_answer', new.y, new.impact_answer;
    end if;
    if new.x is distinct from (case when new.plausible = 'both' then 74 else 24 end) then
      raise exception 'matrix_placements: confirmed x (%) does not match mxPlace(%) for plausible', new.x, new.plausible;
    end if;
    return new;
  end if;

  -- v3 placement: y from the number of ticked choices, x from the bet (mxImpactY / MX_BET_X).
  if new.bet is null then
    raise exception 'matrix_placements: a confirmed v3 placement needs a bet';
  end if;
  v_n := coalesce(array_length(new.choice_ids, 1), 0);
  if new.y is distinct from (case v_n when 0 then 76 when 1 then 40 when 2 then 30 when 3 then 20 else 12 end) then
    raise exception 'matrix_placements: confirmed y (%) does not match mxImpactY(%)', new.y, v_n;
  end if;
  if new.x is distinct from (case when new.bet in (1, 5) then 16 when new.bet in (2, 4) then 60 else 86 end) then
    raise exception 'matrix_placements: confirmed x (%) does not match MX_BET_X(%)', new.x, new.bet;
  end if;
  -- The legacy columns are derived, never independent: a client that writes them itself must
  -- write the same values place_force_v3 would, or readers of impact_answer/plausible (the
  -- Predetermined panel, exports) would disagree with the dot's own position.
  if new.impact_answer is distinct from (case when v_n = 0 then 'no' when v_n <= 2 then 'somewhat' else 'completely' end) then
    raise exception 'matrix_placements: impact_answer (%) does not match % ticked choices', new.impact_answer, v_n;
  end if;
  if new.plausible is distinct from (case new.bet when 1 then 'a' when 5 then 'b' else 'both' end) then
    raise exception 'matrix_placements: plausible (%) does not match bet %', new.plausible, new.bet;
  end if;

  return new;
end;
$$ language plpgsql;

-- place_force_v3 — same shape and the same rejection rules as 0040's place_force (signal must
-- be in the project, poles must be named, every assessed event must be linked to the signal),
-- but it derives y/x/impact_answer/plausible from the two v3 answers so no client can save an
-- inconsistent coordinate. security invoker, so matrix_placements' RLS still applies on top.
-- The old place_force is deliberately left in place and working.
create or replace function public.place_force_v3(
  p_project uuid,
  p_signal uuid,
  p_choice_ids uuid[],
  p_bet smallint,
  p_event_ids uuid[]
) returns public.matrix_placements
language plpgsql
security invoker
as $$
declare
  v_pole_a text;
  v_pole_b text;
  v_unlinked_count int;
  v_n int;
  v_y numeric;
  v_x numeric;
  v_impact text;
  v_plausible text;
  v_result public.matrix_placements;
begin
  if p_choice_ids is null then
    raise exception 'place_force_v3: p_choice_ids must be an array (use ''{}'' for "none of these")';
  end if;
  if p_bet is null or p_bet < 1 or p_bet > 5 then
    raise exception 'place_force_v3: invalid bet %', p_bet;
  end if;

  select pole_a, pole_b into v_pole_a, v_pole_b
  from public.signals
  where id = p_signal and project_id = p_project;
  if not found then
    raise exception 'place_force_v3: signal % is not in project %', p_signal, p_project;
  end if;
  if v_pole_a is null or v_pole_b is null then
    raise exception 'place_force_v3: signal % has no pole_a/pole_b set', p_signal;
  end if;

  if p_event_ids is not null and array_length(p_event_ids, 1) > 0 then
    select count(*) into v_unlinked_count
    from unnest(p_event_ids) as eid
    where not exists (
      select 1 from public.event_signal_links
      where event_id = eid and signal_id = p_signal
    );
    if v_unlinked_count > 0 then
      raise exception 'place_force_v3: % of the given event(s) are not linked to signal %', v_unlinked_count, p_signal;
    end if;
  end if;

  -- The choice ids themselves are validated by enforce_matrix_placement_choices on write, so a
  -- bad id raises there rather than being silently dropped here.
  v_n := coalesce(array_length(p_choice_ids, 1), 0);
  v_y := case v_n when 0 then 76 when 1 then 40 when 2 then 30 when 3 then 20 else 12 end;
  v_x := case when p_bet in (1, 5) then 16 when p_bet in (2, 4) then 60 else 86 end;
  v_impact := case when v_n = 0 then 'no' when v_n <= 2 then 'somewhat' else 'completely' end;
  v_plausible := case p_bet when 1 then 'a' when 5 then 'b' else 'both' end;

  insert into public.matrix_placements (
    project_id, signal_id, x, y, impact_answer, plausible, confirmed,
    choice_ids, bet, assessed_event_ids, assessed_by, assessed_at, updated_at
  ) values (
    p_project, p_signal, v_x, v_y, v_impact, v_plausible, true,
    p_choice_ids, p_bet, p_event_ids, auth.uid(), now(), now()
  )
  on conflict (project_id, signal_id) do update set
    x = excluded.x,
    y = excluded.y,
    impact_answer = excluded.impact_answer,
    plausible = excluded.plausible,
    confirmed = true,
    choice_ids = excluded.choice_ids,
    bet = excluded.bet,
    assessed_event_ids = excluded.assessed_event_ids,
    assessed_by = excluded.assessed_by,
    assessed_at = excluded.assessed_at,
    updated_at = now()
  returning * into v_result;

  return v_result;
end;
$$;

-- `mp.*` already carries the two new columns; the view is recreated only because a Postgres
-- view's column list is fixed at creation time and wouldn't otherwise pick them up.
drop view if exists public.matrix_placements_v;
create view public.matrix_placements_v
with (security_invoker = true)
as
select
  mp.*,
  case
    when mp.y < 50 then (case when mp.x > 50 then 'critical' else 'predetermined' end)
    else (case when mp.x > 50 then 'monitor' else 'background' end)
  end as quadrant,
  case mp.plausible
    when 'a' then s.pole_a
    when 'b' then s.pole_b
    else null
  end as settled_pole
from public.matrix_placements mp
join public.signals s on s.id = mp.signal_id;

alter table public.strategic_choices enable row level security;

-- Mirrors EXACTLY the predicate on matrix_placements (0039) — never `using (true)`.
-- Dropped first because Postgres has no "create policy if not exists"; RLS stays enabled across
-- the pair, so there is no window where the table is readable without the predicate.
drop policy if exists "manage rows in own org's projects" on public.strategic_choices;
create policy "manage rows in own org's projects" on public.strategic_choices
  for all
  using (project_id in (select id from public.projects where org_id = public.current_org_id()))
  with check (project_id in (select id from public.projects where org_id = public.current_org_id()));

-- Matrix v3's choices stream to every open tab the same way placements/axes/headlines already
-- do. Realtime membership in this project is normally set on the live database rather than in a
-- migration (0041_matrix_v2_realtime.sql was emptied out for exactly that reason), so this is
-- written to be safe to run against a database where it has already been enabled by hand.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'strategic_choices'
     )
  then
    alter publication supabase_realtime add table public.strategic_choices;
  end if;
end
$$;
