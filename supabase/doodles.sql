-- Drawings on memories. Run it once, after schema.sql and profiles.sql: paste all of it into the SQL
-- editor of the Supabase project. It keeps everything that is there, and running it again does no
-- harm. Versions of the app from before and after it both work with it.

begin;

-- What was drawn, as the short text in mobile/src/core/doodle.ts. Null when there is nothing.
alter table linger.saved_memory add column if not exists doodle text check (length(doodle) <= 20000);
-- A reported drawing is kept with the report.
alter table linger.report add column if not exists doodle text;

-- As before, with the drawing. Saving without one removes it.
create or replace function public.save_memory(memory jsonb, people uuid[], backup boolean) returns integer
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
    note, media_path, thumbnail_path, backed_up, details, doodle
  ) values (
    this, me, (memory ->> 'place_id')::uuid, memory ->> 'place_name',
    (memory ->> 'latitude')::double precision, (memory ->> 'longitude')::double precision,
    memory ->> 'kind', (memory ->> 'captured_at')::bigint, memory ->> 'time_zone',
    (memory ->> 'heading')::double precision, memory ->> 'note',
    memory ->> 'media_path', memory ->> 'thumbnail_path', backup,
    case when backup then memory -> 'details' end,
    memory ->> 'doodle'
  )
  on conflict (id) do update set
    place_id = excluded.place_id, place_name = excluded.place_name,
    latitude = excluded.latitude, longitude = excluded.longitude,
    captured_at = excluded.captured_at, time_zone = excluded.time_zone,
    heading = excluded.heading, note = excluded.note,
    backed_up = excluded.backed_up, details = excluded.details, doodle = excluded.doodle
  where m.owner = me;

  delete from linger.recipient where memory_id = this and user_id <> all (people);
  insert into linger.recipient (memory_id, user_id)
  select this, person from unnest(people) as person where linger.are_friends(me, person)
  on conflict do nothing;

  select count(*) into total from linger.recipient where memory_id = this;
  return total;
end $$;

-- As before, with the drawing.
create or replace function public.my_backup() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id, 'place_id', m.place_id, 'place_name', m.place_name,
    'latitude', m.latitude, 'longitude', m.longitude, 'kind', m.kind,
    'captured_at', m.captured_at, 'time_zone', m.time_zone, 'heading', m.heading, 'note', m.note,
    'doodle', m.doodle,
    'media_path', m.media_path, 'thumbnail_path', m.thumbnail_path, 'details', m.details,
    'people', (select coalesce(jsonb_agg(r.user_id), '[]') from linger.recipient r where r.memory_id = m.id)
  ) order by m.captured_at desc), '[]')
  from linger.saved_memory m where m.owner = auth.uid() and m.backed_up
$$;

-- As before, with the drawing. What a function returns can't be changed in place.
drop function if exists public.open_friend_place(uuid, uuid, double precision, double precision);
create function public.open_friend_place(person uuid, place uuid, lat double precision, lon double precision)
returns table (
  id uuid, kind text, captured_at bigint, time_zone text, heading double precision, note text,
  media_path text, thumbnail_path text, doodle text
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
    select m.id, m.kind, m.captured_at, m.time_zone, m.heading, m.note, m.media_path, m.thumbnail_path, m.doodle
    from linger.saved_memory m join linger.recipient r on r.memory_id = m.id
    where m.owner = person and m.place_id = place and r.user_id = me and not r.hidden
    order by m.captured_at;
end $$;

-- As before, with the drawing.
create or replace function public.report_memory(memory uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  insert into linger.report (reporter, owner, memory_id, kind, note, media_path, doodle)
  select me, m.owner, m.id, m.kind, m.note, m.media_path, m.doodle
  from linger.saved_memory m join linger.recipient r on r.memory_id = m.id
  where m.id = memory and r.user_id = me;
  update linger.recipient r set hidden = true where r.memory_id = memory and r.user_id = me;
end $$;

-- Supabase lets everyone call new functions, signed in or not. These need an account.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('save_memory', 'my_backup', 'open_friend_place', 'report_memory')
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

commit;

-- Tells the server's web address about the changes right away.
notify pgrst, 'reload schema';
