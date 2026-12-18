-- Tide & Tackle: AI fish ID (step 5).
-- The identify-fish Edge Function calls Claude with the owner's Anthropic key
-- (a function secret, never in the app), logs every call here, and refuses
-- once the monthly spending cap or a person's daily limit is reached.
-- Safe to run more than once.

create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(10, 5) not null default 0,
  species text
);
create index if not exists ai_usage_by_time on public.ai_usage (created_at);
create index if not exists ai_usage_by_user on public.ai_usage (user_id, created_at);

-- Limits. Change them in the SQL editor, e.g.:
--   update public.ai_settings set monthly_cap_usd = 10 where id = 1;
create table if not exists public.ai_settings (
  id integer primary key default 1 check (id = 1),
  enabled boolean not null default true,
  monthly_cap_usd numeric(10, 2) not null default 5,
  daily_limit_per_person integer not null default 15
);
insert into public.ai_settings (id) values (1) on conflict do nothing;

-- People can see their own usage. Only the Edge Function (service role) writes.
alter table public.ai_usage enable row level security;
alter table public.ai_settings enable row level security;
revoke all on public.ai_usage, public.ai_settings from anon, authenticated;
grant select on public.ai_usage, public.ai_settings to authenticated;
drop policy if exists "own ai usage" on public.ai_usage;
create policy "own ai usage" on public.ai_usage for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "family reads ai settings" on public.ai_settings;
create policy "family reads ai settings" on public.ai_settings for select to authenticated using (true);

-- The Edge Function uses the service role, which on newer projects has no
-- table rights by default: it reads the settings and logs each call.
grant select, insert on public.ai_usage to service_role;
grant select on public.ai_settings to service_role;
