-- Tide & Tackle: private sync (step 3)
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to re-run.
--
-- Each person's spots and catches are stored as JSON records, private to them.
-- Photos go in a private storage bucket, in a folder named after the user id.
-- Access is enforced here with row-level security, so the public "anon" key
-- in the app can only ever reach the signed-in person's own data.

-- ---------------------------------------------------------------- records
create table if not exists public.spots (
  user_id     uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  id          text   not null,
  data        jsonb,                      -- the spot (null for a deleted one)
  updated_at  bigint not null,            -- ms, set by the phone; newest wins
  deleted     boolean not null default false,
  synced_at   timestamptz not null default now(), -- set by the server; phones pull rows newer than their last pull
  primary key (user_id, id)
);

create table if not exists public.catches (like public.spots including all);
alter table public.catches drop constraint if exists catches_user_id_fkey;
alter table public.catches add constraint catches_user_id_fkey foreign key (user_id) references auth.users (id) on delete cascade;

-- Keep the newer copy if an older edit arrives late, and stamp synced_at.
create or replace function public.tt_newest_wins() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return old;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists spots_newest_wins on public.spots;
create trigger spots_newest_wins before insert or update on public.spots
  for each row execute function public.tt_newest_wins();
drop trigger if exists catches_newest_wins on public.catches;
create trigger catches_newest_wins before insert or update on public.catches
  for each row execute function public.tt_newest_wins();

create index if not exists spots_pull on public.spots (user_id, synced_at);
create index if not exists catches_pull on public.catches (user_id, synced_at);

-- New Supabase projects don't grant table access automatically.
-- Signed-in users get it (row-level security below limits them to their
-- own rows); logged-out visitors get none.
grant select, insert, update, delete on public.spots, public.catches to authenticated;
revoke all on public.spots, public.catches from anon;

alter table public.spots enable row level security;
alter table public.catches enable row level security;

drop policy if exists "own spots" on public.spots;
create policy "own spots" on public.spots for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own catches" on public.catches;
create policy "own catches" on public.catches for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------- photos
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

drop policy if exists "own photos read" on storage.objects;
create policy "own photos read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own photos write" on storage.objects;
create policy "own photos write" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own photos update" on storage.objects;
create policy "own photos update" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own photos delete" on storage.objects;
create policy "own photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
