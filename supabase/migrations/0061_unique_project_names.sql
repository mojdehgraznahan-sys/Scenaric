-- Project names are unique within an org, ignoring case and surrounding spaces
-- (src/lib/projects/name.ts holds the matching app-side checks).
--
-- Existing duplicates are renamed first, or the index can't be built: in each org, the oldest
-- project keeps its name and later ones become "<name> (2)", "<name> (3)", … (skipping any
-- suffix that is itself already taken).
--
-- Safe to re-run.
--
-- ───────────── PREVIEW — run this first, on its own, to see what will be renamed ─────────────
-- select org_id, name, created_at
-- from (
--   select p.*, row_number() over (partition by org_id, lower(btrim(name)) order by created_at, id) as rn
--   from public.projects p
-- ) d
-- where rn > 1
-- order by org_id, lower(btrim(name)), created_at;
-- ─────────────────────────────────────────────────────────────────────────────────────────────

do $$
declare
  r record;
  n int;
  candidate text;
begin
  for r in
    select id, org_id, btrim(name) as base
    from (
      select p.*, row_number() over (partition by org_id, lower(btrim(name)) order by created_at, id) as rn
      from public.projects p
    ) d
    where rn > 1
    order by created_at, id
  loop
    n := 2;
    loop
      candidate := r.base || ' (' || n || ')';
      exit when not exists (
        select 1 from public.projects
        where org_id = r.org_id and lower(btrim(name)) = lower(candidate)
      );
      n := n + 1;
    end loop;
    update public.projects set name = candidate, updated_at = now() where id = r.id;
  end loop;
end;
$$;

create unique index if not exists projects_org_name_unique_idx
  on public.projects (org_id, lower(btrim(name)));
