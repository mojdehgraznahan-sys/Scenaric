-- Early access requests from the landing page (beta, 2026-12-27). The landing page's form
-- replaces "Start planning free": visitors leave their details, a super admin sees them in
-- Admin. One row per email (asking again updates the row instead of duplicating it).
--
-- Inserts come only from the server (requestEarlyAccess, service-role client) so the public
-- form never needs write access. Reading is for super admins only.
--
-- Safe to re-run.

create table if not exists public.early_access_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  company text,
  role text,
  message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists early_access_requests_email_key on public.early_access_requests (lower(email));

alter table public.early_access_requests enable row level security;

drop policy if exists "super admins read early access requests" on public.early_access_requests;
create policy "super admins read early access requests" on public.early_access_requests
  for select to authenticated using (public.is_super_admin());
