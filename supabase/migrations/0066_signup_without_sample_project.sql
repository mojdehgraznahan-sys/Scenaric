-- New-user sign-up (handle_new_user), same as 0060 except:
--  * No sample project. New users used to get an "APAC Expansion 2030" project with only a focal
--    question and summary; their first project is now the one they create in onboarding.
--    Existing sample projects are left as they are.
--  * The name from the sign-up form (auth metadata "name") is trimmed, and a blank one counts as
--    no name: the profile name stays empty and the workspace is named after the email instead.
-- Invite sign-ups are unchanged: they join the inviting workspace with the invited role.
--
-- Safe to re-run.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  new_org_id uuid;
  v_token text := nullif(new.raw_user_meta_data->>'invite_token', '');
  v_name text := nullif(btrim(new.raw_user_meta_data->>'name'), '');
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
      values (new.id, v_inv.org_id, v_name, new.email, v_inv.role);

      update public.org_invites set accepted_at = now(), accepted_by = new.id where id = v_inv.id;
      return new;
    end if;
  end if;

  insert into public.orgs (name)
  values (coalesce(v_name, split_part(new.email, '@', 1)) || '''s workspace')
  returning id into new_org_id;

  insert into public.profiles (id, org_id, name, email)
  values (new.id, new_org_id, v_name, new.email);

  return new;
end;
$$;
