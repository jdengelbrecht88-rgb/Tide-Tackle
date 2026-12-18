-- Tide & Tackle: post notifications and the fish ID admin page.
-- Run after 001–003. Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Push notifications
-- Each phone that turns notifications on saves its push subscription here.
-- The notify-post Edge Function (service role) reads them to send alerts.
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, delete on public.push_subscriptions to service_role;

drop policy if exists "own push subscriptions" on public.push_subscriptions;
create policy "own push subscriptions" on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Set once a new post's notification has gone out, so it's never sent twice
-- (editing a post doesn't notify again).
alter table public.posts add column if not exists notified_at timestamptz;
grant select, update on public.posts to service_role;
grant select on public.profiles to service_role;

-- ---------------------------------------------------------------------------
-- Fish ID admin page
-- Admins see everyone's usage and can change the limits. Everyone else still
-- sees only their own usage and can't change anything.
-- ---------------------------------------------------------------------------
drop policy if exists "admin reads all ai usage" on public.ai_usage;
create policy "admin reads all ai usage" on public.ai_usage for select to authenticated using ((select public.is_admin()));

grant update (enabled, monthly_cap_usd, daily_limit_per_person) on public.ai_settings to authenticated;
drop policy if exists "admin changes ai settings" on public.ai_settings;
create policy "admin changes ai settings" on public.ai_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

alter table public.ai_settings drop constraint if exists ai_settings_sane_limits;
alter table public.ai_settings add constraint ai_settings_sane_limits
  check (monthly_cap_usd between 0 and 500 and daily_limit_per_person between 0 and 200);

-- Everyone in the family with their email, for the admin page only.
-- Returns nothing unless the caller is an admin.
create or replace function public.family_members()
returns table (user_id uuid, email text, display_name text, last_sign_in_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.email::text, p.display_name, u.last_sign_in_at
  from auth.users u
  left join public.profiles p on p.user_id = u.id
  where exists (select 1 from public.admins a where a.user_id = (select auth.uid()))
  order by coalesce(p.display_name, u.email)
$$;
revoke execute on function public.family_members() from public, anon;
grant execute on function public.family_members() to authenticated;

-- The push key pair. Created by the push Edge Function on first use and only
-- readable by it (no policies, no grants for signed-in users). Nothing to set up.
create table if not exists public.push_keys (
  id integer primary key default 1 check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.push_keys enable row level security;
revoke all on public.push_keys from anon, authenticated;
grant select, insert on public.push_keys to service_role;
