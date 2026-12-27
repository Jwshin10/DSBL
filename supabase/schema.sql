-- The server side of friends, sharing and backup. Paste all of it into the SQL editor of a new Supabase
-- project and run it once. See mobile/README.md, "Friends, sharing and backup".
--
-- The app can't read or write any table. It can only call the functions in `public` below, and
-- each one checks who is asking. A friend's content leaves the server only through
-- `open_friend_place`, and a backup only through `my_backup`, to its owner.

begin;

create schema linger;
revoke all on schema linger from public, anon, authenticated;

create table linger.profile (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

-- One row per pair, with the smaller ID first. Accepted once `accepted_at` is set.
create table linger.friendship (
  a uuid not null references linger.profile (id) on delete cascade,
  b uuid not null references linger.profile (id) on delete cascade,
  requested_by uuid not null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (a, b),
  check (a < b),
  check (requested_by in (a, b))
);
create index friendship_b on linger.friendship (b);

create table linger.block (
  blocker uuid not null references linger.profile (id) on delete cascade,
  blocked uuid not null references linger.profile (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

-- Where people with the "Nearby" screen open are right now. Rows last seconds.
create table linger.nearby (
  user_id uuid primary key references linger.profile (id) on delete cascade,
  latitude double precision not null,
  longitude double precision not null,
  seen_at timestamptz not null default now()
);

-- Memories that are shared, backed up or both.
create table linger.saved_memory (
  id uuid primary key,
  owner uuid not null references linger.profile (id) on delete cascade,
  place_id uuid not null,
  place_name text check (length(place_name) <= 200),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  kind text not null check (kind in ('photo', 'video', 'note')),
  captured_at bigint not null,
  time_zone text not null check (length(time_zone) <= 100),
  heading double precision,
  note text check (length(note) <= 20000),
  media_path text,
  thumbnail_path text,
  -- Kept for its owner, even if it isn't shared with anyone.
  backed_up boolean not null default false,
  -- What only the owner's phone needs to restore it. Never sent to friends.
  details jsonb check (length(details::text) <= 2000),
  sent_at timestamptz not null default now()
);
create index saved_memory_place on linger.saved_memory (owner, place_id);

create table linger.recipient (
  memory_id uuid not null references linger.saved_memory (id) on delete cascade,
  user_id uuid not null references linger.profile (id) on delete cascade,
  -- Files can be downloaded for a short while after the place was opened.
  opened_at timestamptz,
  -- Removed from their own map by the person it was shared with.
  hidden boolean not null default false,
  primary key (memory_id, user_id)
);
create index recipient_user on linger.recipient (user_id);

-- For you to read in the Supabase dashboard. Kept even if the memory is deleted.
create table linger.report (
  id bigint generated always as identity primary key,
  reporter uuid,
  owner uuid,
  memory_id uuid,
  kind text,
  note text,
  media_path text,
  created_at timestamptz not null default now()
);

alter table linger.profile enable row level security;
alter table linger.friendship enable row level security;
alter table linger.block enable row level security;
alter table linger.nearby enable row level security;
alter table linger.saved_memory enable row level security;
alter table linger.recipient enable row level security;
alter table linger.report enable row level security;

-- Helpers ---------------------------------------------------------------------------------------

-- The person asking. Fails unless they are signed in and have chosen a username.
create function linger.me() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from linger.profile where id = me) then
    raise exception 'no_profile';
  end if;
  return me;
end $$;

create function linger.are_friends(x uuid, y uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from linger.friendship
    where a = least(x, y) and b = greatest(x, y) and accepted_at is not null
  )
$$;

create function linger.blocked_between(x uuid, y uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from linger.block
    where (blocker = x and blocked = y) or (blocker = y and blocked = x)
  )
$$;

create function linger.metres(lat1 double precision, lon1 double precision, lat2 double precision, lon2 double precision)
returns double precision
language sql immutable set search_path = '' as $$
  select 2 * 6371008.8 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)
  )))
$$;

-- Ends everything between two people: the friendship and what they shared with each other.
create function linger.part(x uuid, y uuid) returns void
language plpgsql set search_path = '' as $$
begin
  delete from linger.friendship where a = least(x, y) and b = greatest(x, y);
  delete from linger.recipient r using linger.saved_memory m
  where m.id = r.memory_id
    and ((m.owner = x and r.user_id = y) or (m.owner = y and r.user_id = x));
end $$;

-- Account ---------------------------------------------------------------------------------------

create function public.set_username(name text) returns text
language plpgsql security definer set search_path = '' as $$
declare wanted text := lower(trim(name));
begin
  if auth.uid() is null then raise exception 'signed_out'; end if;
  if wanted is null or wanted !~ '^[a-z0-9_]{3,20}$' then return 'invalid'; end if;
  insert into linger.profile (id, username) values (auth.uid(), wanted)
  on conflict (id) do update set username = excluded.username;
  return 'ok';
exception when unique_violation then
  return 'taken';
end $$;

create function public.friends_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'signed_out'; end if;
  return (
    with pair as (
      select p.id, p.username, f.accepted_at, f.requested_by
      from linger.friendship f
      join linger.profile p on p.id = case when f.a = me then f.b else f.a end
      where me in (f.a, f.b)
    ), person as (
      select jsonb_build_object('id', id, 'username', username) as who, username, accepted_at, requested_by
      from pair
    )
    select jsonb_build_object(
      'username', (select username from linger.profile where id = me),
      'friends', coalesce((select jsonb_agg(who order by username) from person where accepted_at is not null), '[]'),
      'incoming', coalesce((select jsonb_agg(who order by username) from person where accepted_at is null and requested_by <> me), '[]'),
      'outgoing', coalesce((select jsonb_agg(who order by username) from person where accepted_at is null and requested_by = me), '[]'),
      'blocked', coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username) order by p.username)
        from linger.block b join linger.profile p on p.id = b.blocked where b.blocker = me), '[]'),
      'backup', (select count(*) from linger.saved_memory where owner = me and backed_up)
    )
  );
end $$;

-- Everything belonging to the account goes with it. The app removes the files first.
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'signed_out'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Friends ---------------------------------------------------------------------------------------

-- Someone who has blocked you looks the same as someone who doesn't exist.
create function public.request_friend(name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := linger.me();
  them uuid;
  found_row linger.friendship;
begin
  select id into them from linger.profile where username = lower(trim(name));
  if them = me then return 'self'; end if;
  if them is null or linger.blocked_between(me, them) then return 'not_found'; end if;

  select * into found_row from linger.friendship where a = least(me, them) and b = greatest(me, them);
  if found_row.accepted_at is not null then return 'already'; end if;
  if found_row.requested_by = me then return 'sent'; end if;
  if found_row.requested_by = them then
    update linger.friendship set accepted_at = now() where a = least(me, them) and b = greatest(me, them);
    return 'accepted';
  end if;

  if (select count(*) from linger.friendship where requested_by = me and accepted_at is null) >= 50 then
    return 'too_many';
  end if;
  insert into linger.friendship (a, b, requested_by) values (least(me, them), greatest(me, them), me)
  on conflict do nothing;
  return 'sent';
end $$;

create function public.answer_friend(person uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  if accept then
    update linger.friendship set accepted_at = now()
    where a = least(me, person) and b = greatest(me, person) and requested_by = person and accepted_at is null;
  else
    delete from linger.friendship
    where a = least(me, person) and b = greatest(me, person) and accepted_at is null;
  end if;
end $$;

create function public.remove_friend(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform linger.part(linger.me(), person);
end $$;

create function public.block_person(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  if person = me then return; end if;
  perform linger.part(me, person);
  insert into linger.block (blocker, blocked) values (me, person) on conflict do nothing;
end $$;

create function public.unblock_person(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from linger.block where blocker = linger.me() and blocked = person;
end $$;

-- Says "I'm here with the screen open" and returns others who are too. Never returns a distance
-- or a position: only who.
create function public.nearby_people(lat double precision, lon double precision)
returns table (id uuid, username text)
language plpgsql security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  if lat is null or lon is null or lat not between -90 and 90 or lon not between -180 and 180 then
    raise exception 'bad_location';
  end if;
  delete from linger.nearby n where n.seen_at < now() - interval '30 seconds';
  insert into linger.nearby as n (user_id, latitude, longitude, seen_at) values (me, lat, lon, now())
  on conflict (user_id) do update set latitude = lat, longitude = lon, seen_at = now();
  return query
    select p.id, p.username
    from linger.nearby n join linger.profile p on p.id = n.user_id
    where n.user_id <> me
      and linger.metres(lat, lon, n.latitude, n.longitude) <= 150
      and not linger.are_friends(me, n.user_id)
      and not linger.blocked_between(me, n.user_id)
    order by p.username
    limit 50;
end $$;

create function public.stop_nearby() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from linger.nearby where user_id = auth.uid();
end $$;

-- Sharing and backup ---------------------------------------------------------------------------------------

-- Stores a memory or updates it, shared with exactly these friends. Anyone who isn't a friend is
-- left out. Returns how many people it is shared with.
create function public.save_memory(memory jsonb, people uuid[], backup boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := linger.me();
  this uuid := (memory ->> 'id')::uuid;
  folder text := me::text || '/' || this::text || '/';
  total integer;
begin
  if exists (select 1 from linger.saved_memory where id = this and owner <> me) then
    raise exception 'not_yours';
  end if;
  if coalesce(memory ->> 'media_path', folder) not like folder || '%'
    or coalesce(memory ->> 'thumbnail_path', folder) not like folder || '%' then
    raise exception 'bad_path';
  end if;

  insert into linger.saved_memory as m (
    id, owner, place_id, place_name, latitude, longitude, kind, captured_at, time_zone, heading,
    note, media_path, thumbnail_path, backed_up, details
  ) values (
    this, me, (memory ->> 'place_id')::uuid, memory ->> 'place_name',
    (memory ->> 'latitude')::double precision, (memory ->> 'longitude')::double precision,
    memory ->> 'kind', (memory ->> 'captured_at')::bigint, memory ->> 'time_zone',
    (memory ->> 'heading')::double precision, memory ->> 'note',
    memory ->> 'media_path', memory ->> 'thumbnail_path', backup,
    case when backup then memory -> 'details' end
  )
  on conflict (id) do update set
    place_id = excluded.place_id, place_name = excluded.place_name,
    latitude = excluded.latitude, longitude = excluded.longitude,
    captured_at = excluded.captured_at, time_zone = excluded.time_zone,
    heading = excluded.heading, note = excluded.note,
    backed_up = excluded.backed_up, details = excluded.details
  where m.owner = me;

  delete from linger.recipient where memory_id = this and user_id <> all (people);
  insert into linger.recipient (memory_id, user_id)
  select this, person from unnest(people) as person where linger.are_friends(me, person)
  on conflict do nothing;

  select count(*) into total from linger.recipient where memory_id = this;
  return total;
end $$;

-- Your files for one memory, or all of them, so the app can remove them. Read from the files
-- themselves, so one left by an upload that never finished is found too. Runs as the person
-- asking, limited by the policies below. An array, because long lists of rows are cut off.
create function public.my_files(memory uuid default null) returns text[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(o.name), '{}') from storage.objects o
  where o.bucket_id = 'memories'
    and (storage.foldername(o.name))[1] = auth.uid()::text
    and (memory is null or (storage.foldername(o.name))[2] = memory::text)
$$;

-- Takes one of your memories, or all of them, off the server: from friends and from the backup.
create function public.remove_memories(memory uuid default null) returns void
language sql security definer set search_path = '' as $$
  delete from linger.saved_memory where owner = auth.uid() and (memory is null or id = memory)
$$;

-- Everything you backed up, with who it is shared with, to restore on a new phone.
create function public.my_backup() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id, 'place_id', m.place_id, 'place_name', m.place_name,
    'latitude', m.latitude, 'longitude', m.longitude, 'kind', m.kind,
    'captured_at', m.captured_at, 'time_zone', m.time_zone, 'heading', m.heading, 'note', m.note,
    'media_path', m.media_path, 'thumbnail_path', m.thumbnail_path, 'details', m.details,
    'people', (select coalesce(jsonb_agg(r.user_id), '[]') from linger.recipient r where r.memory_id = m.id)
  ) order by m.captured_at desc), '[]')
  from linger.saved_memory m where m.owner = auth.uid() and m.backed_up
$$;

-- What a locked place may show: who, where, its name and how many. Nothing about the content.
create function public.friend_places()
returns table (owner uuid, username text, place_id uuid, name text, latitude double precision, longitude double precision, memories bigint)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  return query
    select m.owner, p.username, m.place_id, max(m.place_name), avg(m.latitude), avg(m.longitude), count(*)
    from linger.recipient r
    join linger.saved_memory m on m.id = r.memory_id
    join linger.profile p on p.id = m.owner
    where r.user_id = me and not r.hidden
    group by m.owner, p.username, m.place_id;
end $$;

-- The only way to a shared memory's content. The phone says where it is, and the place must be
-- within the distance at which the app would lock it again.
create function public.open_friend_place(person uuid, place uuid, lat double precision, lon double precision)
returns table (
  id uuid, kind text, captured_at bigint, time_zone text, heading double precision, note text,
  media_path text, thumbnail_path text
)
language plpgsql security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  if not coalesce((
    select linger.metres(lat, lon, f.latitude, f.longitude) <= 110
    from public.friend_places() f where f.owner = person and f.place_id = place
  ), false) then
    raise exception 'too_far';
  end if;
  update linger.recipient r set opened_at = now()
  from linger.saved_memory m
  where m.id = r.memory_id and m.owner = person and m.place_id = place and r.user_id = me and not r.hidden;
  return query
    select m.id, m.kind, m.captured_at, m.time_zone, m.heading, m.note, m.media_path, m.thumbnail_path
    from linger.saved_memory m join linger.recipient r on r.memory_id = m.id
    where m.owner = person and m.place_id = place and r.user_id = me and not r.hidden
    order by m.captured_at;
end $$;

create function public.hide_friend_place(person uuid, place uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  update linger.recipient r set hidden = true
  from linger.saved_memory m
  where m.id = r.memory_id and m.owner = person and m.place_id = place and r.user_id = me;
end $$;

create function public.report_memory(memory uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  insert into linger.report (reporter, owner, memory_id, kind, note, media_path)
  select me, m.owner, m.id, m.kind, m.note, m.media_path
  from linger.saved_memory m join linger.recipient r on r.memory_id = m.id
  where m.id = memory and r.user_id = me;
  update linger.recipient r set hidden = true where r.memory_id = memory and r.user_id = me;
end $$;

-- Files -----------------------------------------------------------------------------------------

-- True for a short while after `open_friend_place`.
create function public.can_read_shared_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from linger.recipient r join linger.saved_memory m on m.id = r.memory_id
    where r.user_id = auth.uid() and not r.hidden
      and r.opened_at > now() - interval '15 minutes'
      and path in (m.media_path, m.thumbnail_path)
  )
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('memories', 'memories', false, 52428800, array['image/jpeg', 'video/quicktime', 'video/mp4']);

-- Files live in a folder named after their owner.
create policy "Add your own files" on storage.objects for insert to authenticated
with check (bucket_id = 'memories' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Remove your own files" on storage.objects for delete to authenticated
using (bucket_id = 'memories' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Read your own files and places you have opened" on storage.objects for select to authenticated
using (
  bucket_id = 'memories'
  and ((storage.foldername(name))[1] = auth.uid()::text or public.can_read_shared_file(name))
);

-- Supabase lets everyone call new functions, signed in or not. These need an account.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in (
      'set_username', 'friends_overview', 'delete_account', 'request_friend', 'answer_friend',
      'remove_friend', 'block_person', 'unblock_person', 'nearby_people', 'stop_nearby',
      'save_memory', 'my_files', 'remove_memories', 'my_backup', 'friend_places', 'open_friend_place',
      'hide_friend_place', 'report_memory', 'can_read_shared_file'))
      or n.nspname = 'linger'
  loop
    execute format('revoke all on function %s from public, anon', f);
    if f::text not like 'linger.%' then
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
end $$;

commit;
