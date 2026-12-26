-- Onboarding v3 + Settings › Project (design/handoff/2026-12-25), and the event "basis" labels
-- for AI-suggested events (Stage 4 of the same plan).
--
-- Deliberate departures from the handoff's Prompt 2/7, agreed 2026-12-25:
--  * Answers stay in the existing onboarding_answers table (one column per answer) rather than a
--    new jsonb blob: getOnboardingAnswers already returns them under the handoff's own short keys
--    (awake, decision, owner, o1, given, actors, good, bad) and ~10 AI call sites read that shape.
--    Only `uncert` (uncertain_most) and `know` (need_to_know) are new.
--  * Prompt 7's one-off script is folded in here: you run migrations by hand in the SQL editor,
--    so the data mapping lives in this file, with a preview query below to run FIRST.
--  * Industry: the old onboarding pre-selected "Technology" (and the signup starter project used
--    it), so a "Technology" project can't be told apart from an untouched default. Those, and old
--    values with no close match in the new list, become NULL — Settings › Project then asks the
--    user to choose. Every other old value was a deliberate change from the default and is mapped
--    to the nearest new option.
--
-- Safe to re-run.
--
-- ───────────── PREVIEW — run this first, on its own, to see what will change ─────────────
-- select
--   (select count(*) from public.projects) as projects,
--   (select count(*) from public.projects where industry is null or industry in
--      ('', 'Technology', 'Media & Telecommunications', 'Real Estate', 'Agriculture & Food',
--       'Professional Services', 'Education')
--      or industry not in ('Energy','Healthcare','Industrials & Manufacturing','Consumer Goods',
--        'Retail & E-commerce','Transportation & Logistics','Financial Services','Public Sector',
--        'Other','Energy & Utilities','Healthcare & Life Sciences','Manufacturing & Industrials',
--        'Consumer Goods & Retail','Transport & Logistics')) as will_have_no_industry,
--   (select count(*) from public.projects where horizon not in ('1-2 years','3-5 years','5-10 years','10+ years')) as horizons_to_normalise,
--   (select count(*) from public.onboarding_answers) as answer_rows,
--   (select count(*) from public.onboarding_answers
--      where coalesce(oracle_q2,'') <> '' or coalesce(oracle_q3,'') <> '' or coalesce(genuinely_uncertain,'') <> '') as answers_folded_into_uncert,
--   (select count(*) from public.onboarding_answers
--      where coalesce(if_wrong_breaks,'') <> '' or coalesce(turning_points,'') <> '') as answers_kept_but_hidden;
-- ───────────────────────────────────────────────────────────────────────────────────────────

-- ---------------------------------------------------------------- projects: horizon
alter table public.projects drop constraint if exists projects_horizon_check;
update public.projects set horizon = replace(horizon, '–', '-') where horizon like '%–%';
update public.projects set horizon = trim(horizon);
update public.projects set horizon = '5-10 years'
  where horizon not in ('1-2 years', '3-5 years', '5-10 years', '10+ years');
alter table public.projects alter column horizon set default '5-10 years';
alter table public.projects
  add constraint projects_horizon_check check (horizon in ('1-2 years', '3-5 years', '5-10 years', '10+ years'));

-- ---------------------------------------------------------------- projects: industry
alter table public.projects drop constraint if exists projects_industry_check;
alter table public.projects alter column industry drop not null;
alter table public.projects alter column industry drop default;
update public.projects set industry = case industry
    when 'Energy' then 'Energy & Utilities'
    when 'Healthcare' then 'Healthcare & Life Sciences'
    when 'Industrials & Manufacturing' then 'Manufacturing & Industrials'
    when 'Consumer Goods' then 'Consumer Goods & Retail'
    when 'Retail & E-commerce' then 'Consumer Goods & Retail'
    when 'Transportation & Logistics' then 'Transport & Logistics'
    else industry
  end;
update public.projects set industry = null
  where industry is not null and industry not in (
    'Energy & Utilities', 'Technology', 'Financial Services', 'Healthcare & Life Sciences', 'Consumer Goods & Retail',
    'Manufacturing & Industrials', 'Transport & Logistics', 'Public Sector', 'Other'
  );
-- "Technology" is in the new list too, but every pre-v3 one is indistinguishable from the old
-- pre-selected default, so it's cleared — ONCE. projects.company doesn't exist until this
-- migration adds it below, so its absence marks the first run; a re-run never clears a
-- "Technology" a user has since chosen.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'projects' and column_name = 'company') then
    update public.projects set industry = null where industry = 'Technology';
  end if;
end $$;
alter table public.projects
  add constraint projects_industry_check check (industry is null or industry in (
    'Energy & Utilities', 'Technology', 'Financial Services', 'Healthcare & Life Sciences',
    'Consumer Goods & Retail', 'Manufacturing & Industrials', 'Transport & Logistics', 'Public Sector', 'Other'
  ));

-- ---------------------------------------------------------------- projects: company
alter table public.projects add column if not exists company text;
update public.projects p
set company = nullif(trim(oa.company_name), '')
from public.onboarding_answers oa
where oa.project_id = p.id and p.company is null and nullif(trim(oa.company_name), '') is not null;

-- ---------------------------------------------------------------- onboarding answers
-- Everything that already exists went through the old onboarding to the end, so it's complete.
-- Done only when completed_at is first added: a re-run must never mark a half-finished v3 setup
-- as complete.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'onboarding_answers' and column_name = 'completed_at') then
    alter table public.onboarding_answers add column completed_at timestamptz;
    update public.onboarding_answers set completed_at = created_at;
  end if;
end $$;

alter table public.onboarding_answers
  add column if not exists uncertain_most text,
  add column if not exists need_to_know text,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists updated_by uuid references public.profiles(id) on delete set null;

-- uncert = the old second/third "questions for the future" plus the old "genuinely uncertain",
-- joined with "; ". The old columns stay stored (never shown again), so nothing is lost.
update public.onboarding_answers
set uncertain_most = nullif(concat_ws('; ', nullif(trim(oracle_q2), ''), nullif(trim(oracle_q3), ''), nullif(trim(genuinely_uncertain), '')), '')
where uncertain_most is null;

-- 0057's convention: viewers read, never write.
drop policy if exists "writers only: insert" on public.onboarding_answers;
drop policy if exists "writers only: update" on public.onboarding_answers;
drop policy if exists "writers only: delete" on public.onboarding_answers;
create policy "writers only: insert" on public.onboarding_answers as restrictive for insert to authenticated with check (public.can_write());
create policy "writers only: update" on public.onboarding_answers as restrictive for update to authenticated using (public.can_write()) with check (public.can_write());
create policy "writers only: delete" on public.onboarding_answers as restrictive for delete to authenticated using (public.can_write());

-- ---------------------------------------------------------------- narrative
create table if not exists public.project_narratives (
  project_id uuid primary key references public.projects(id) on delete cascade,
  situation text not null,
  worry text not null,
  uncertainties text not null,
  motion text not null,
  hope text not null,
  focal text not null,
  edited boolean not null default false,
  -- 'template' = written from the answers without the model (the AI couldn't be reached).
  source text not null default 'ai' check (source in ('ai', 'template')),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);

create table if not exists public.project_narrative_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  sections jsonb not null,
  reason text not null check (reason in ('generated', 'regenerated', 'autosave', 'undo')),
  created_at timestamptz not null default now()
);
create index if not exists project_narrative_versions_project_idx on public.project_narrative_versions(project_id, created_at desc);

-- Keep the last 20 versions per project.
create or replace function public.trim_project_narrative_versions()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  delete from public.project_narrative_versions
  where project_id = new.project_id
    and id not in (
      select id from public.project_narrative_versions
      where project_id = new.project_id
      order by created_at desc
      limit 20
    );
  return new;
end;
$$;
drop trigger if exists trim_project_narrative_versions on public.project_narrative_versions;
create trigger trim_project_narrative_versions
  after insert on public.project_narrative_versions
  for each row execute function public.trim_project_narrative_versions();

-- ---------------------------------------------------------------- industry research
create table if not exists public.research_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  industry text not null,
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists research_runs_project_idx on public.research_runs(project_id, started_at desc);

create table if not exists public.research_findings (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.research_runs(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  category text not null,
  text text not null,
  source_url text not null,
  source_title text,
  published_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists research_findings_project_idx on public.research_findings(project_id, created_at desc);

-- ---------------------------------------------------------------- RLS on the new tables
do $$
declare
  t text;
begin
  foreach t in array array['project_narratives', 'project_narrative_versions', 'research_runs', 'research_findings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "manage rows in own org''s projects" on public.%I', t);
    execute format(
      'create policy "manage rows in own org''s projects" on public.%I
         for all
         using (project_id in (select id from public.projects where org_id = public.current_org_id()))
         with check (project_id in (select id from public.projects where org_id = public.current_org_id()))',
      t
    );
    execute format('drop policy if exists "writers only: insert" on public.%I', t);
    execute format('drop policy if exists "writers only: update" on public.%I', t);
    execute format('drop policy if exists "writers only: delete" on public.%I', t);
    execute format('create policy "writers only: insert" on public.%I as restrictive for insert to authenticated with check (public.can_write())', t);
    execute format('create policy "writers only: update" on public.%I as restrictive for update to authenticated using (public.can_write()) with check (public.can_write())', t);
    execute format('create policy "writers only: delete" on public.%I as restrictive for delete to authenticated using (public.can_write())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- AI-suggested events: basis
-- Stage 4: every drafted event says what it rests on. 'imagined' = a closed-book creative prompt
-- with no source, always labelled as such (SCHWARTZ_METHODOLOGY_SKILL.md, "Creative suggestions").
alter table public.event_proposals
  add column if not exists basis text check (basis in ('source', 'knowledge_base', 'story', 'imagined')),
  add column if not exists rationale text;
update public.event_proposals
set basis = case when insight_id is not null then 'knowledge_base' when citation_url is not null then 'source' else null end
where basis is null;

-- Stage 4: "wider view" forces — not from the team's answers or sources — carry their why.
alter table public.force_proposals
  add column if not exists wider_view boolean not null default false,
  add column if not exists source text check (source in ('inbox', 'knowledge_base', 'story', 'wider_view'));

-- ---------------------------------------------------------------- signup trigger
-- Same as 0057, except the starter project no longer gets a pre-filled "Technology" industry:
-- only the user's own choice sets it.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  new_org_id uuid;
  v_token text := nullif(new.raw_user_meta_data->>'invite_token', '');
  v_inv public.org_invites;
begin
  if v_token is not null then
    select * into v_inv from public.org_invites
    where token_hash = public.invite_token_hash(v_token)
      and accepted_at is null
      and revoked_at is null
      and expires_at > now()
      and email = lower(new.email)
    for update;

    if found then
      insert into public.profiles (id, org_id, name, email, role)
      values (new.id, v_inv.org_id, new.raw_user_meta_data->>'name', new.email, v_inv.role);

      update public.org_invites set accepted_at = now(), accepted_by = new.id where id = v_inv.id;
      return new;
    end if;
  end if;

  insert into public.orgs (name)
  values (coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)) || '''s workspace')
  returning id into new_org_id;

  insert into public.profiles (id, org_id, name, email)
  values (new.id, new_org_id, new.raw_user_meta_data->>'name', new.email);

  insert into public.projects (
    org_id, name, focal_question, horizon, industry, summary, created_by
  ) values (
    new_org_id,
    'APAC Expansion 2030',
    'How should we approach SEA market entry given geopolitical uncertainty over the next 5-10 years?',
    '5-10 years',
    null,
    'Strategic planning for Southeast Asia expansion across Indonesia, Vietnam, Philippines, and Thailand markets.',
    new.id
  );

  return new;
end;
$$;
