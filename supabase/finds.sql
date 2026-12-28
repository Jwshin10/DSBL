-- Tells a sender when a friend finds what they left. Run it once, after schema.sql: paste all of it
-- into the SQL editor of the Supabase project. It keeps everything that is there, and running it
-- again does no harm. Versions of the app from before and after it both work with it.

begin;

-- When the person first opened it. `opened_at` moves on each open, this never does.
-- Deliberately not filled in from `opened_at`: visits made before friends were told that the sender
-- learns of them stay private. Don't backfill it.
alter table linger.recipient add column if not exists first_opened_at timestamptz;

create or replace function linger.keep_first_open() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.first_opened_at := coalesce(old.first_opened_at, new.opened_at);
  return new;
end $$;

-- A trigger, so `open_friend_place` stays as it is.
drop trigger if exists keep_first_open on linger.recipient;
create trigger keep_first_open before update of opened_at on linger.recipient
for each row execute function linger.keep_first_open();

-- A memory moved to another place hasn't been found there, so its earlier visits are forgotten.
-- The next one counts again.
create or replace function linger.forget_first_open() returns trigger
language plpgsql set search_path = '' as $$
begin
  update linger.recipient set first_opened_at = null where memory_id = new.id;
  return null;
end $$;

drop trigger if exists forget_first_open on linger.saved_memory;
create trigger forget_first_open after update of place_id on linger.saved_memory
for each row when (old.place_id is distinct from new.place_id)
execute function linger.forget_first_open();

-- Which friends have found something of yours, where and when, newest first: one row for each
-- friend and place. The time is the last one at which they opened something there for the first
-- time. Nothing about the content, or about where the friend is now.
create or replace function public.my_finds()
returns table (friend uuid, username text, place_id uuid, name text, found_at bigint)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := linger.me();
begin
  return query
    select r.user_id, p.username, m.place_id, max(m.place_name),
      floor(extract(epoch from max(r.first_opened_at)) * 1000)::bigint
    from linger.saved_memory m
    join linger.recipient r on r.memory_id = m.id
    join linger.profile p on p.id = r.user_id
    where m.owner = me and r.first_opened_at is not null
      and linger.are_friends(me, r.user_id)
      and not linger.blocked_between(me, r.user_id)
    group by r.user_id, p.username, m.place_id
    order by max(r.first_opened_at) desc;
end $$;

-- Supabase lets everyone call new functions, signed in or not. This one needs an account.
revoke all on function linger.keep_first_open() from public, anon;
revoke all on function linger.forget_first_open() from public, anon;
revoke all on function public.my_finds() from public, anon;
grant execute on function public.my_finds() to authenticated;

commit;

-- Tells the server's web address about the new function right away.
notify pgrst, 'reload schema';
