-- Limits that keep one person from using up the server or finding out where others are. Run it once,
-- after schema.sql, profiles.sql and doodles.sql: paste all of it into the SQL editor of the Supabase
-- project. It keeps everything that is there, and running it again does no harm. Versions of the app
-- from before and after it both work with it.

begin;

-- Storage ---------------------------------------------------------------------------------------

-- How much each person may keep, in bytes. The free plan has 1 GB for everyone together. To change
-- it, change the number and run this file again.
create or replace function linger.storage_limit() returns bigint
language sql immutable set search_path = '' as $$ select 200 * 1024 * 1024::bigint $$;

-- What the person asking has left. The last file may go over, as its size isn't known beforehand.
create or replace function public.storage_left() returns bigint
language sql stable security definer set search_path = '' as $$
  select greatest(0, linger.storage_limit() - coalesce(sum((o.metadata ->> 'size')::bigint), 0))::bigint
  from storage.objects o
  where o.bucket_id = 'memories' and o.name like auth.uid()::text || '/%'
$$;

-- As before, while there is room.
drop policy if exists "Add your own files" on storage.objects;
create policy "Add your own files" on storage.objects for insert to authenticated
with check (
  bucket_id = 'memories' and (storage.foldername(name))[1] = auth.uid()::text and public.storage_left() > 0
);

-- Reports ---------------------------------------------------------------------------------------

create index if not exists report_media on linger.report (media_path);

-- Whether one of your own files was reported.
create or replace function public.is_reported_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from linger.report r where r.media_path = path and r.owner = auth.uid())
$$;

-- As before, but a reported photo or video stays until whoever runs the project has looked at it and
-- deleted the report. Removing one simply leaves it there, so the rest is still removed.
drop policy if exists "Remove your own files" on storage.objects;
create policy "Remove your own files" on storage.objects for delete to authenticated
using (
  bucket_id = 'memories' and (storage.foldername(name))[1] = auth.uid()::text
  and not public.is_reported_file(name)
);

-- As before, but only once: a memory is off your map after you report it.
create or replace function public.report_memory(memory uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  insert into linger.report (reporter, owner, memory_id, kind, note, media_path, doodle)
  select me, m.owner, m.id, m.kind, m.note, m.media_path, m.doodle
  from linger.saved_memory m join linger.recipient r on r.memory_id = m.id
  where m.id = memory and r.user_id = me and not r.hidden;
  update linger.recipient r set hidden = true where r.memory_id = memory and r.user_id = me;
end $$;

-- Dates -----------------------------------------------------------------------------------------

-- From 1900 to 2200. Phones can't show some dates far outside that. `not valid` leaves what is there.
alter table linger.saved_memory drop constraint if exists saved_memory_date;
alter table linger.saved_memory add constraint saved_memory_date
  check (captured_at between -2208988800000 and 7258118400000) not valid;

-- Nearby ----------------------------------------------------------------------------------------

-- Where someone was when it last counted as another spot. Goes with the rest of the row in seconds.
alter table linger.nearby
  add column if not exists counted_latitude double precision,
  add column if not exists counted_longitude double precision;

-- How many spots someone has looked from in a day. Says nothing about where.
create table if not exists linger.nearby_use (
  user_id uuid primary key references linger.profile (id) on delete cascade,
  since timestamptz not null default now(),
  spots integer not null default 1
);
alter table linger.nearby_use enable row level security;

-- As before, but positions are rounded to areas of about 80 m, so nobody can work out more than that
-- by asking from many spots, and each person can look from 60 spots a day. Two people standing
-- together can be in areas next to each other, so the reach is larger than the distance meant.
create or replace function public.nearby_people(lat double precision, lon double precision)
returns table (id uuid, username text, avatar text)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := linger.me();
  step constant double precision := 0.0007;
  rough_lat double precision;
  rough_lon double precision;
  lon_step double precision;
  spot linger.nearby;
  used integer;
begin
  if lat is null or lon is null or lat not between -90 and 90 or lon not between -180 and 180 then
    raise exception 'bad_location';
  end if;
  rough_lat := round(lat / step) * step;
  -- Degrees of longitude get narrower toward the poles.
  lon_step := step / greatest(cos(radians(rough_lat)), 0.01);
  rough_lon := round(lon / lon_step) * lon_step;

  delete from linger.nearby n where n.seen_at < now() - interval '30 seconds';
  select n.* into spot from linger.nearby n where n.user_id = me for update;
  -- A position that wavers while standing still doesn't count.
  if spot.counted_latitude is null
    or linger.metres(rough_lat, rough_lon, spot.counted_latitude, spot.counted_longitude) > 120 then
    insert into linger.nearby_use as u (user_id) values (me)
    on conflict (user_id) do update set
      spots = case when u.since < now() - interval '1 day' then 1 else u.spots + 1 end,
      since = case when u.since < now() - interval '1 day' then now() else u.since end
    returning u.spots into used;
    if used > 60 then raise exception 'too_many_spots'; end if;
    spot.counted_latitude := rough_lat;
    spot.counted_longitude := rough_lon;
  end if;

  insert into linger.nearby as n (user_id, latitude, longitude, seen_at, counted_latitude, counted_longitude)
  values (me, rough_lat, rough_lon, now(), spot.counted_latitude, spot.counted_longitude)
  on conflict (user_id) do update set
    latitude = excluded.latitude, longitude = excluded.longitude, seen_at = excluded.seen_at,
    counted_latitude = excluded.counted_latitude, counted_longitude = excluded.counted_longitude;
  return query
    select p.id, p.username, p.avatar
    from linger.nearby n join linger.profile p on p.id = n.user_id
    where n.user_id <> me
      and linger.metres(rough_lat, rough_lon, n.latitude, n.longitude) <= 200
      and not linger.are_friends(me, n.user_id)
      and not linger.blocked_between(me, n.user_id)
    order by p.username
    limit 50;
end $$;

-- Supabase lets everyone call new functions, signed in or not. These need an account.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('storage_left', 'is_reported_file', 'report_memory', 'nearby_people')
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function linger.storage_limit() from public, anon, authenticated;

commit;

-- Tells the server's web address about the changes right away.
notify pgrst, 'reload schema';
