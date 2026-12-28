-- Avatars and profiles. Run it once, after schema.sql: paste all of it into the SQL editor of the
-- Supabase project. It keeps everything that is there, and running it again does no harm.
-- Versions of the app from before and after it both work with it.

begin;

alter table linger.profile
  -- What the person looks like, one letter or digit per part: see mobile/src/core/avatar.ts.
  -- Null until they have chosen.
  add column if not exists avatar text check (avatar ~ '^[0-9a-z]{1,32}$'),
  add column if not exists about text check (length(about) between 1 and 160);

create or replace function public.set_avatar(code text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  if code is null then raise exception 'bad_avatar'; end if;
  update linger.profile set avatar = code where id = me;
end $$;

-- Empty removes it.
create or replace function public.set_about(words text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  update linger.profile set about = nullif(trim(words), '') where id = me;
end $$;

-- As before, with what people look like. Only friends also see each other's words and since when.
create or replace function public.friends_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'signed_out'; end if;
  return (
    with pair as (
      select p.id, p.username, p.avatar, p.about, f.accepted_at, f.requested_by
      from linger.friendship f
      join linger.profile p on p.id = case when f.a = me then f.b else f.a end
      where me in (f.a, f.b)
    ), person as (
      select jsonb_build_object('id', id, 'username', username, 'avatar', avatar) as who,
        about, username, accepted_at, requested_by
      from pair
    )
    select jsonb_build_object(
      'username', (select username from linger.profile where id = me),
      'avatar', (select avatar from linger.profile where id = me),
      'about', (select about from linger.profile where id = me),
      'friends', coalesce((
        select jsonb_agg(who || jsonb_build_object(
          'about', about, 'since', floor(extract(epoch from accepted_at) * 1000)::bigint
        ) order by username)
        from person where accepted_at is not null), '[]'),
      'incoming', coalesce((select jsonb_agg(who order by username) from person where accepted_at is null and requested_by <> me), '[]'),
      'outgoing', coalesce((select jsonb_agg(who order by username) from person where accepted_at is null and requested_by = me), '[]'),
      'blocked', coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username) order by p.username)
        from linger.block b join linger.profile p on p.id = b.blocked where b.blocker = me), '[]'),
      'backup', (select count(*) from linger.saved_memory where owner = me and backed_up)
    )
  );
end $$;

-- As before, with what people look like. What a function returns can't be changed in place.
drop function if exists public.nearby_people(double precision, double precision);
create function public.nearby_people(lat double precision, lon double precision)
returns table (id uuid, username text, avatar text)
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
    select p.id, p.username, p.avatar
    from linger.nearby n join linger.profile p on p.id = n.user_id
    where n.user_id <> me
      and linger.metres(lat, lon, n.latitude, n.longitude) <= 150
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
      and p.proname in ('set_avatar', 'set_about', 'friends_overview', 'nearby_people')
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

commit;

-- Tells the server's web address about the new functions right away.
notify pgrst, 'reload schema';
