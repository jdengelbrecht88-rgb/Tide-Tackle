-- Tide & Tackle: family feed (step 4).
-- Every signed-in user is family (sign-ups are off), so everyone signed in can
-- read the feed. People can only add or change their own posts, comments,
-- reactions and name. Admins (see the end) can remove anything.
-- Safe to run more than once.

create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  updated_at timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);

-- Runs as the caller: they can only see their own admin row, which is all it checks.
create or replace function public.is_admin() returns boolean
language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  catch_id text not null check (char_length(catch_id) <= 64),
  species text not null check (char_length(species) between 1 and 80),
  length_cm numeric check (length_cm is null or length_cm between 0 and 1000),
  weight_kg numeric check (weight_kg is null or weight_kg between 0 and 1000),
  bait text check (char_length(bait) <= 120),
  area text check (char_length(area) <= 80),
  caption text check (char_length(caption) <= 1000),
  caught_on date not null,
  photo_path text check (photo_path is null or photo_path like user_id::text || '/%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, catch_id)
);
create index if not exists posts_newest on public.posts (created_at desc);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists comments_by_post on public.comments (post_id, created_at);

create table if not exists public.reactions (
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  emoji text not null check (emoji in ('🎣', '👏', '😮', '😂')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, emoji)
);
create index if not exists reactions_by_user on public.reactions (user_id);
create index if not exists comments_by_user on public.comments (user_id);

-- Only signed-in users; nothing for anon.
grant select, insert, update, delete on public.profiles, public.posts, public.comments, public.reactions to authenticated;
revoke all on public.profiles, public.posts, public.comments, public.reactions, public.admins from anon;
revoke all on public.admins from authenticated;
grant select on public.admins to authenticated;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter table public.profiles enable row level security;
alter table public.admins enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;

drop policy if exists "see own admin row" on public.admins;
create policy "see own admin row" on public.admins for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "family reads names" on public.profiles;
drop policy if exists "own name insert" on public.profiles;
drop policy if exists "own name update" on public.profiles;
create policy "family reads names" on public.profiles for select to authenticated using (true);
create policy "own name insert" on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own name update" on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "family reads posts" on public.posts;
drop policy if exists "own posts insert" on public.posts;
drop policy if exists "own posts update" on public.posts;
drop policy if exists "own or admin deletes posts" on public.posts;
create policy "family reads posts" on public.posts for select to authenticated using (true);
create policy "own posts insert" on public.posts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own posts update" on public.posts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own or admin deletes posts" on public.posts for delete to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "family reads comments" on public.comments;
drop policy if exists "own comments insert" on public.comments;
drop policy if exists "own or admin deletes comments" on public.comments;
create policy "family reads comments" on public.comments for select to authenticated using (true);
create policy "own comments insert" on public.comments for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own or admin deletes comments" on public.comments for delete to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "family reads reactions" on public.reactions;
drop policy if exists "own reactions insert" on public.reactions;
drop policy if exists "own reactions delete" on public.reactions;
create policy "family reads reactions" on public.reactions for select to authenticated using (true);
create policy "own reactions insert" on public.reactions for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own reactions delete" on public.reactions for delete to authenticated using (user_id = (select auth.uid()));

-- Feed photos: a separate bucket the whole family can read. Each person
-- uploads into a folder named after their user id. Private backups stay in "photos".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feed', 'feed', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "family reads feed photos" on storage.objects;
drop policy if exists "own feed photos insert" on storage.objects;
drop policy if exists "own feed photos update" on storage.objects;
drop policy if exists "own or admin deletes feed photos" on storage.objects;
create policy "family reads feed photos" on storage.objects for select to authenticated using (bucket_id = 'feed');
create policy "own feed photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'feed' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own feed photos update" on storage.objects for update to authenticated
  using (bucket_id = 'feed' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'feed' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own or admin deletes feed photos" on storage.objects for delete to authenticated
  using (bucket_id = 'feed' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));

-- Make someone an admin (run in the SQL editor with their email):
--   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com' on conflict do nothing;

-- Exact spot on posts (family only, so the spot name and position are shared).
alter table public.posts
  add column if not exists spot_name text check (char_length(spot_name) <= 120),
  add column if not exists spot_lat double precision check (spot_lat is null or spot_lat between -90 and 90),
  add column if not exists spot_lon double precision check (spot_lon is null or spot_lon between -180 and 180),
  add column if not exists spot_type text check (spot_type is null or spot_type in ('pier', 'beach', 'river'));
