-- Whether Claude AI credits have run out (src/lib/ai/credits.ts).
--
-- The app calls Anthropic with one API key for every workspace, so this is a single, app-wide
-- row rather than per org. The server sets credits_exhausted_at when an AI call fails because
-- the account has no credit, and clears it on the next successful AI call. Every signed-in user
-- can read it, so the app can show a banner; only the server (service role) writes it.
--
-- Safe to re-run.

create table if not exists public.ai_service_status (
  id boolean primary key default true check (id),
  credits_exhausted_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into public.ai_service_status (id) values (true) on conflict (id) do nothing;

alter table public.ai_service_status enable row level security;

drop policy if exists "signed-in users read AI status" on public.ai_service_status;
create policy "signed-in users read AI status" on public.ai_service_status
  for select to authenticated using (true);
