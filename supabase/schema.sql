-- ============================================================================
-- Daily Tasks & Prayer Timeline — Supabase Schema
-- Run this script in the Supabase SQL Editor.
-- ============================================================================

-- 1. Generic sync table for all user records across devices.
--    Kinds:
--      - 'task'          : normal tasks (title, tag/period, order, done state)
--      - 'variable_task' : variable tasks (title, anchor, dayOffset, offsetMin, durationMin, done)
--      - 'settings'      : app settings (sleep settings, location, alarm settings, sound settings)
--    Deletions are soft (deleted = true) so they propagate to other devices.
create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at bigint not null, -- Client-side epoch milliseconds for conflict resolution
  deleted boolean not null default false,
  server_updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

-- 2. Trigger function to stamp server_updated_at = now() on every insert or update.
--    Used as a monotonic pull cursor when syncing changes to clients.
create or replace function public.set_server_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.server_updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_records_set_server_updated_at on public.records;
create trigger trg_records_set_server_updated_at
before insert or update on public.records
for each row
execute function public.set_server_updated_at();

-- 3. Index on (user_id, server_updated_at) for fast incremental pulls.
create index if not exists idx_records_user_server_updated_at
  on public.records (user_id, server_updated_at);

-- 4. Row Level Security (RLS): each user can only access their own rows.
alter table public.records enable row level security;

drop policy if exists "Users can select own records" on public.records;
create policy "Users can select own records"
  on public.records
  for select
  using (user_id = auth.uid());

drop policy if exists "Users can insert own records" on public.records;
create policy "Users can insert own records"
  on public.records
  for insert
  with check (user_id = auth.uid());

drop policy if exists "Users can update own records" on public.records;
create policy "Users can update own records"
  on public.records
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users can delete own records" on public.records;
create policy "Users can delete own records"
  on public.records
  for delete
  using (user_id = auth.uid());
