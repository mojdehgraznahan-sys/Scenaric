-- Org roles (owner / editor / viewer), email invites into an existing org, and a platform-level
-- super admin who can open any org ("view-as") with full access.
--
-- How it hangs together: every RLS policy since 0003 (plus the sources storage policy and
-- list_projects_with_progress) scopes rows through public.current_org_id(). This migration:
--   1. makes current_org_id() return the org a super admin is viewing, so the whole app follows
--      that switch with no per-table changes;
--   2. adds RESTRICTIVE write policies (insert/update/delete) on every org-scoped table that
--      require public.can_write() — viewers can read but never write. Restrictive policies are
--      ANDed with the existing permissive ones, so none of the old policies are rewritten.
--      >>> Any NEW org/project-scoped table added after this migration must get the same three
--      >>> restrictive policies (see the loop below) or viewers will be able to write to it.
--   3. stops users editing their own role / org_id / is_super_admin (the old "update own profile"
--      policy allowed it — column-level grants now limit self-updates to name and home_view);
--   4. adds org_invites + the RPCs that move people between orgs (security definer, each with
--      its own owner / last-owner checks), and an admin_access_log for every view-as session.
--
-- Bootstrapping a super admin (there is deliberately no UI for this) — run once in the SQL editor:
--   update public.profiles set is_super_admin = true where email = '<your login email>';
--
-- Safe to re-run: every create is guarded (if not exists / drop-then-create / create or replace).

-- ---------------------------------------------------------------- profiles: role, super admin
update public.profiles set role = lower(trim(role));
update public.profiles set role = 'owner' where role not in ('owner', 'editor', 'viewer');
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('owner', 'editor', 'viewer'));

alter table public.profiles
  add column if not exists is_super_admin boolean not null default false,
  add column if not exists viewing_org_id uuid references public.orgs(id) on delete set null;

-- Users may only change their own display name and home view; role, org_id, is_super_admin
-- and viewing_org_id change only through the security-definer functions below.
revoke update on public.profiles from anon, authenticated;
grant update (name, home_view) on public.profiles to authenticated;

-- A super admin viewing another org no longer matches "select profiles in own org" for their
-- own row (current_org_id() is the viewed org), so /me would fail without this.
drop policy if exists "select own profile" on public.profiles;
create policy "select own profile" on public.profiles
  for select using (id = auth.uid());

-- ---------------------------------------------------------------- org-context helpers
create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer set search_path = public
as $$
  select case when p.is_super_admin and p.viewing_org_id is not null then p.viewing_org_id else p.org_id end
  from public.profiles p
  where p.id = auth.uid()
$$;

-- A super admin inside view-as acts as an owner of the viewed org (full access, per product
-- decision); everyone else gets their own profile role.
create or replace function public.current_org_role()
returns text
language sql
stable
security definer set search_path = public
as $$
  select case when p.is_super_admin and p.viewing_org_id is not null then 'owner' else p.role end
  from public.profiles p
  where p.id = auth.uid()
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select coalesce((select p.is_super_admin from public.profiles p where p.id = auth.uid()), false)
$$;

create or replace function public.can_write()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select coalesce(public.current_org_role() in ('owner', 'editor'), false)
$$;

-- ---------------------------------------------------------------- viewer enforcement
-- Every public table whose policies scope through current_org_id() (projects and every
-- project-scoped table), except the org/membership tables handled explicitly below.
do $$
declare
  t text;
begin
  for t in
    select distinct tablename
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') like '%current_org_id%' or coalesce(with_check, '') like '%current_org_id%')
      and tablename not in ('orgs', 'profiles', 'org_invites', 'admin_access_log')
  loop
    execute format('drop policy if exists "writers only: insert" on public.%I', t);
    execute format('drop policy if exists "writers only: update" on public.%I', t);
    execute format('drop policy if exists "writers only: delete" on public.%I', t);
    execute format(
      'create policy "writers only: insert" on public.%I as restrictive for insert to authenticated
         with check (public.can_write())', t);
    execute format(
      'create policy "writers only: update" on public.%I as restrictive for update to authenticated
         using (public.can_write()) with check (public.can_write())', t);
    execute format(
      'create policy "writers only: delete" on public.%I as restrictive for delete to authenticated
         using (public.can_write())', t);
  end loop;
end $$;

-- Source files (0007). Scoped to the sources bucket so other buckets are unaffected.
drop policy if exists "sources writers only: insert" on storage.objects;
drop policy if exists "sources writers only: update" on storage.objects;
drop policy if exists "sources writers only: delete" on storage.objects;
create policy "sources writers only: insert" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'sources' or public.can_write());
create policy "sources writers only: update" on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'sources' or public.can_write())
  with check (bucket_id <> 'sources' or public.can_write());
create policy "sources writers only: delete" on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'sources' or public.can_write());

-- Only owners may rename the org.
drop policy if exists "update own org" on public.orgs;
drop policy if exists "owners update own org" on public.orgs;
create policy "owners update own org" on public.orgs
  for update
  using (id = public.current_org_id() and public.current_org_role() = 'owner')
  with check (id = public.current_org_id() and public.current_org_role() = 'owner');

-- ---------------------------------------------------------------- invites
create table if not exists public.org_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  email text not null check (email = lower(email) and position('@' in email) > 1),
  role text not null check (role in ('owner', 'editor', 'viewer')),
  -- sha256 hex of the random token; the raw token only ever lives in the emailed link.
  token_hash text not null unique,
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references public.profiles(id) on delete set null,
  revoked_at timestamptz
);
create index if not exists org_invites_org_id_idx on public.org_invites(org_id);
-- One open invite per email per org; re-inviting rotates the token on that row instead.
create unique index if not exists org_invites_one_open_per_email
  on public.org_invites(org_id, email)
  where accepted_at is null and revoked_at is null;

alter table public.org_invites enable row level security;
drop policy if exists "owners manage their org's invites" on public.org_invites;
create policy "owners manage their org's invites" on public.org_invites
  for all to authenticated
  using (org_id = public.current_org_id() and public.current_org_role() = 'owner')
  with check (org_id = public.current_org_id() and public.current_org_role() = 'owner');

create or replace function public.invite_token_hash(p_token text)
returns text
language sql
immutable
as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
$$;

-- Public (anon-callable) lookup for the /invite/[token] landing page. Returns at most one row,
-- and only for the exact token — never lists other invites.
create or replace function public.get_invite_preview(p_token text)
returns table (org_name text, inviter_name text, email text, role text, status text)
language sql
stable
security definer set search_path = public
as $$
  select
    o.name,
    coalesce(nullif(p.name, ''), p.email),
    i.email,
    i.role,
    case
      when i.revoked_at is not null then 'revoked'
      when i.accepted_at is not null then 'accepted'
      when i.expires_at <= now() then 'expired'
      else 'valid'
    end
  from public.org_invites i
  join public.orgs o on o.id = i.org_id
  left join public.profiles p on p.id = i.invited_by
  where i.token_hash = public.invite_token_hash(p_token)
$$;

-- Creates an empty personal org for a profile that is leaving its team (removed member).
create or replace function public.create_personal_org(p_name text, p_email text)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  new_org_id uuid;
begin
  insert into public.orgs (name)
  values (coalesce(nullif(p_name, ''), split_part(p_email, '@', 1)) || '''s workspace')
  returning id into new_org_id;
  return new_org_id;
end;
$$;
revoke execute on function public.create_personal_org(text, text) from public, anon, authenticated;

-- Existing (logged-in) user accepts an invite: moves their profile into the inviting org.
create or replace function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_inv public.org_invites;
  v_me public.profiles;
  v_auth_email text;
  v_other_members int;
  v_other_owners int;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_inv from public.org_invites
  where token_hash = public.invite_token_hash(p_token)
  for update;
  if not found then raise exception 'invite_not_found'; end if;
  if v_inv.revoked_at is not null then raise exception 'invite_revoked'; end if;
  if v_inv.accepted_at is not null then raise exception 'invite_already_used'; end if;
  if v_inv.expires_at <= now() then raise exception 'invite_expired'; end if;

  select lower(u.email) into v_auth_email from auth.users u where u.id = auth.uid();
  if v_auth_email is distinct from v_inv.email then
    raise exception 'invite_email_mismatch';
  end if;

  select * into v_me from public.profiles where id = auth.uid() for update;

  if v_me.org_id <> v_inv.org_id and v_me.role = 'owner' then
    select count(*) into v_other_members from public.profiles where org_id = v_me.org_id and id <> v_me.id;
    select count(*) into v_other_owners from public.profiles where org_id = v_me.org_id and id <> v_me.id and role = 'owner';
    if v_other_members > 0 and v_other_owners = 0 then
      raise exception 'last_owner_of_team';
    end if;
  end if;

  update public.profiles
  set org_id = v_inv.org_id, role = v_inv.role, viewing_org_id = null
  where id = v_me.id;

  update public.org_invites set accepted_at = now(), accepted_by = v_me.id where id = v_inv.id;

  return v_inv.org_id;
end;
$$;

-- ---------------------------------------------------------------- member management (owners)
create or replace function public.change_member_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  v_org uuid := public.current_org_id();
  v_target public.profiles;
begin
  if public.current_org_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  if p_role not in ('owner', 'editor', 'viewer') then raise exception 'invalid_role'; end if;

  select * into v_target from public.profiles where id = p_user_id and org_id = v_org for update;
  if not found then raise exception 'member_not_found'; end if;

  if v_target.role = 'owner' and p_role <> 'owner' and not exists (
    select 1 from public.profiles where org_id = v_org and role = 'owner' and id <> p_user_id
  ) then
    raise exception 'last_owner';
  end if;

  update public.profiles set role = p_role where id = p_user_id;
end;
$$;

create or replace function public.remove_member(p_user_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  v_org uuid := public.current_org_id();
  v_target public.profiles;
  v_new_org uuid;
begin
  if public.current_org_role() is distinct from 'owner' then raise exception 'forbidden'; end if;

  select * into v_target from public.profiles where id = p_user_id and org_id = v_org for update;
  if not found then raise exception 'member_not_found'; end if;

  if v_target.role = 'owner' and not exists (
    select 1 from public.profiles where org_id = v_org and role = 'owner' and id <> p_user_id
  ) then
    raise exception 'last_owner';
  end if;

  v_new_org := public.create_personal_org(v_target.name, v_target.email);
  update public.profiles set org_id = v_new_org, role = 'owner', viewing_org_id = null where id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------- super admin
create table if not exists public.admin_access_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id) on delete cascade,
  org_id uuid not null references public.orgs(id) on delete cascade,
  entered_at timestamptz not null default now(),
  exited_at timestamptz
);
create index if not exists admin_access_log_admin_id_idx on public.admin_access_log(admin_id);
alter table public.admin_access_log enable row level security;
drop policy if exists "super admins read access log" on public.admin_access_log;
create policy "super admins read access log" on public.admin_access_log
  for select to authenticated using (public.is_super_admin());

create or replace function public.admin_list_orgs()
returns table (
  org_id uuid,
  org_name text,
  plan text,
  created_at timestamptz,
  members jsonb,
  pending_invites int,
  projects jsonb,
  last_activity timestamptz
)
language plpgsql
stable
security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.is_super_admin() then
    raise exception 'forbidden';
  end if;

  return query
  select
    o.id,
    o.name,
    o.plan,
    o.created_at,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'email', p.email, 'role', p.role) order by p.created_at)
      from public.profiles p where p.org_id = o.id
    ), '[]'::jsonb),
    (select count(*)::int from public.org_invites i
       where i.org_id = o.id and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pr.id,
        'name', pr.name,
        'steps_complete', public.compute_steps_complete(pr.id),
        'archived', pr.archived,
        'updated_at', pr.updated_at
      ) order by pr.updated_at desc)
      from public.projects pr where pr.org_id = o.id
    ), '[]'::jsonb),
    greatest(
      o.created_at,
      (select max(pr.updated_at) from public.projects pr where pr.org_id = o.id),
      (select max(r.created_at) from public.ai_runs r join public.projects pr on pr.id = r.project_id where pr.org_id = o.id)
    )
  from public.orgs o
  order by 8 desc nulls last;
end;
$$;

-- Enter (org id) or exit (null) view-as. Every entry is logged; exits close the open row.
create or replace function public.admin_set_viewing_org(p_org_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  v_target uuid := p_org_id;
begin
  if not public.is_super_admin() then
    raise exception 'forbidden';
  end if;

  if v_target is not null and not exists (select 1 from public.orgs where id = v_target) then
    raise exception 'org_not_found';
  end if;

  -- "Viewing" your own org is just being home.
  if v_target = (select org_id from public.profiles where id = auth.uid()) then
    v_target := null;
  end if;

  update public.admin_access_log set exited_at = now()
  where admin_id = auth.uid() and exited_at is null;

  update public.profiles set viewing_org_id = v_target where id = auth.uid();

  if v_target is not null then
    insert into public.admin_access_log (admin_id, org_id) values (auth.uid(), v_target);
  end if;
end;
$$;

-- ---------------------------------------------------------------- signup trigger
-- Same as 0002, plus: a signup carrying a valid invite token for this email joins the inviting
-- org with the invited role instead of getting a personal org and starter project.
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
    '5–10 years',
    'Technology',
    'Strategic planning for Southeast Asia expansion across Indonesia, Vietnam, Philippines, and Thailand markets.',
    new.id
  );

  return new;
end;
$$;

-- ---------------------------------------------------------------- function grants
revoke execute on function public.get_invite_preview(text) from public;
grant execute on function public.get_invite_preview(text) to anon, authenticated;

revoke execute on function public.accept_invite(text) from public, anon;
revoke execute on function public.change_member_role(uuid, text) from public, anon;
revoke execute on function public.remove_member(uuid) from public, anon;
revoke execute on function public.admin_list_orgs() from public, anon;
revoke execute on function public.admin_set_viewing_org(uuid) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.change_member_role(uuid, text) to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;
grant execute on function public.admin_list_orgs() to authenticated;
grant execute on function public.admin_set_viewing_org(uuid) to authenticated;
