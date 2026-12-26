-- Matrix v4: drag to place (design/matrix_v4_drag/PLAN.md §4).
--
-- The team now places a force by dragging it on the 2x2, instead of answering v3's two questions
-- (ticked strategic choices → y, a 5-step bet → x). Nothing new is stored: x/y hold the position
-- and `plausible` holds which way a force is expected to go ('a'/'b', or 'both' when it could go
-- either way), which matrix_placements_v already turns into settled_pole.
--
--  * matrix_placements.placed_by = 'drag' marks a dragged row. Null = a v2 or v3 row, validated
--    exactly as before.
--  * enforce_matrix_placement_mapping gets a drag branch, checked first. A dragged position is
--    free, but the derived columns still have to agree with it (same discipline as 0054):
--      impact_answer: y < 30 → 'completely', y < 50 → 'somewhat', else 'no'
--      plausible:     x > 50 → 'both'; x <= 50 → 'a', 'b' or null ("not sure yet")
--      bet: null
--    choice_ids is NOT tied to the position any more, but it is kept: Strategy › Decisions'
--    "Choices at stake" reads it (groupForcesByChoice), so a drag never wipes the choices a force
--    was already linked to, and a later screen can still record new links.
--    src/lib/matrix-v4-mapping.ts is the client half of this mapping; its tests pin it.
--  * A v3 write (place_force_v3 sets a bet) onto a row that was dragged clears placed_by, so the
--    row falls back to the v3 rules rather than failing the drag branch.
--  * matrix_placements_confirmed_requires_answers (0039) allows a null plausible on a dragged
--    row: "Plan around it" asks "Which way?", and "Not sure yet" is a real answer.
--  * place_force_drag(project, signal, x, y, plausible) — the one writer the app uses.
--  * matrix_placements_v is recreated only to pick up the new column (a view's column list is
--    fixed when it's created); its definition is unchanged from 0054.
--
-- set_axes is unchanged: it already requires the critical quadrant, which a drag into "Shapes
-- your futures" (x > 50, y < 50) satisfies.
--
-- Safe to re-run.

alter table public.matrix_placements
  add column if not exists placed_by text;

alter table public.matrix_placements
  drop constraint if exists matrix_placements_placed_by_check;
alter table public.matrix_placements
  add constraint matrix_placements_placed_by_check check (placed_by in ('drag'));

alter table public.matrix_placements
  drop constraint if exists matrix_placements_confirmed_requires_answers;
alter table public.matrix_placements
  add constraint matrix_placements_confirmed_requires_answers check (
    confirmed = false
    or (impact_answer is not null and (plausible is not null or placed_by = 'drag'))
  );

create or replace function public.enforce_matrix_placement_mapping() returns trigger as $$
declare
  v_n int;
begin
  -- A v3 answer (it always carries a bet) replaces a dragged placement: the row is v3 again.
  if new.placed_by = 'drag' and new.bet is not null then
    new.placed_by := null;
  end if;

  if not new.confirmed then
    return new;
  end if;

  -- v4 drag placement: free position, derived columns must agree with it. choice_ids is free:
  -- it no longer sets the position (see header).
  if new.placed_by = 'drag' then
    if new.impact_answer is distinct from (case when new.y < 30 then 'completely' when new.y < 50 then 'somewhat' else 'no' end) then
      raise exception 'matrix_placements: impact_answer (%) does not match dragged y (%)', new.impact_answer, new.y;
    end if;
    if new.x > 50 and new.plausible is distinct from 'both' then
      raise exception 'matrix_placements: a force dragged right of centre (x %) could go either way, so plausible must be both', new.x;
    end if;
    if new.x <= 50 and new.plausible = 'both' then
      raise exception 'matrix_placements: a force dragged left of centre (x %) has a settled direction (a, b, or null for not sure yet)', new.x;
    end if;
    return new;
  end if;

  if new.choice_ids is null then
    -- Legacy v2 placement: unchanged rules (0040).
    if new.y is distinct from (case new.impact_answer when 'completely' then 18 when 'somewhat' then 38 when 'no' then 72 end) then
      raise exception 'matrix_placements: confirmed y (%) does not match mxPlace(%) for impact_answer', new.y, new.impact_answer;
    end if;
    if new.x is distinct from (case when new.plausible = 'both' then 74 else 24 end) then
      raise exception 'matrix_placements: confirmed x (%) does not match mxPlace(%) for plausible', new.x, new.plausible;
    end if;
    return new;
  end if;

  -- v3 placement: unchanged rules (0054).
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
  if new.impact_answer is distinct from (case when v_n = 0 then 'no' when v_n <= 2 then 'somewhat' else 'completely' end) then
    raise exception 'matrix_placements: impact_answer (%) does not match % ticked choices', new.impact_answer, v_n;
  end if;
  if new.plausible is distinct from (case new.bet when 1 then 'a' when 5 then 'b' else 'both' end) then
    raise exception 'matrix_placements: plausible (%) does not match bet %', new.plausible, new.bet;
  end if;

  return new;
end;
$$ language plpgsql;

-- security invoker, like place_force/place_force_v3: matrix_placements' RLS still applies on top
-- of the checks below.
create or replace function public.place_force_drag(
  p_project uuid,
  p_signal uuid,
  p_x numeric,
  p_y numeric,
  p_plausible text
) returns public.matrix_placements
language plpgsql
security invoker
as $$
declare
  v_pole_a text;
  v_pole_b text;
  v_x numeric;
  v_y numeric;
  v_impact text;
  v_plausible text;
  v_result public.matrix_placements;
begin
  if p_x is null or p_y is null then
    raise exception 'place_force_drag: x and y are required';
  end if;
  if p_plausible is not null and p_plausible not in ('a', 'b', 'both') then
    raise exception 'place_force_drag: invalid plausible %', p_plausible;
  end if;

  select pole_a, pole_b into v_pole_a, v_pole_b
  from public.signals
  where id = p_signal and project_id = p_project;
  if not found then
    raise exception 'place_force_drag: signal % is not in project %', p_signal, p_project;
  end if;
  if v_pole_a is null or v_pole_b is null then
    raise exception 'place_force_drag: signal % has no pole_a/pole_b set', p_signal;
  end if;

  v_x := round(greatest(0, least(100, p_x)), 1);
  v_y := round(greatest(0, least(100, p_y)), 1);
  v_impact := case when v_y < 30 then 'completely' when v_y < 50 then 'somewhat' else 'no' end;
  -- Right of centre always means "could go either way"; left of centre keeps the given direction,
  -- and a 'both' sent for a left-hand drop becomes "not sure yet".
  v_plausible := case when v_x > 50 then 'both' when p_plausible in ('a', 'b') then p_plausible else null end;

  insert into public.matrix_placements (
    project_id, signal_id, x, y, impact_answer, plausible, confirmed,
    choice_ids, bet, placed_by, assessed_event_ids, assessed_by, assessed_at, updated_at
  ) values (
    p_project, p_signal, v_x, v_y, v_impact, v_plausible, true,
    null, null, 'drag', null, auth.uid(), now(), now()
  )
  on conflict (project_id, signal_id) do update set
    x = excluded.x,
    y = excluded.y,
    impact_answer = excluded.impact_answer,
    plausible = excluded.plausible,
    confirmed = true,
    -- choice_ids deliberately untouched: the links survive a move.
    bet = null,
    placed_by = 'drag',
    assessed_event_ids = null,
    assessed_by = excluded.assessed_by,
    assessed_at = excluded.assessed_at,
    updated_at = now()
  returning * into v_result;

  return v_result;
end;
$$;

-- Same definition as 0054; recreated so `mp.*` includes placed_by.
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
