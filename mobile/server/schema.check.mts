/**
 * Runs supabase/schema.sql, then profiles.sql, doodles.sql and limits.sql, in a real Postgres and checks who can see what, calling it the way
 * the app does: as the `authenticated` role with one person's ID.
 *
 * `npm run test:server`. Uses Node's test runner, because Jest can't load the embedded Postgres.
 */
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';
import { expect } from 'expect';

/** The parts of a Supabase project the schema relies on. */
const SUPABASE = `
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  grant usage on schema public, auth, storage to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id serial, bucket_id text, name text, metadata jsonb);
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated;
  grant usage on all sequences in schema storage to authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`;

const person = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [ANA, BEN, CAT] = [person(1), person(2), person(3)];
const PLACE = person(8);
const MEMORY = person(9);
/** About 111 m of latitude. */
const STEP = 0.001;

let db: PGlite;

/** Runs a query as one person, or signed out. */
async function as<T = Record<string, unknown>>(who: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.uid', $1, true)", [who ?? '']);
    await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
const call = async (who: string | null, expression: string, params: unknown[] = []) =>
  (await as<{ r: unknown }>(who, `select ${expression} as r`, params))[0]!.r;

const befriend = async (a: string, b: string, name: string, back: string) => {
  await call(a, 'request_friend($1)', [name]);
  await call(b, 'request_friend($1)', [back]);
};
const memory = (over: object = {}) => ({
  id: MEMORY, place_id: PLACE, place_name: 'Park', latitude: 51, longitude: 0, kind: 'photo',
  captured_at: 1_700_000_000_000, time_zone: 'UTC', heading: 10, note: 'secret',
  media_path: `${ANA}/${MEMORY}/media.jpg`, thumbnail_path: `${ANA}/${MEMORY}/thumbnail.jpg`, ...over,
});
const share = (people: string[], over: object = {}, who = ANA, backup = false) =>
  call(who, 'save_memory($1::jsonb, $2::uuid[], $3)', [JSON.stringify(memory(over)), people, backup]);
const open = (who: string, lat: number) =>
  as(who, 'select * from open_friend_place($1, $2, $3, 0)', [ANA, PLACE, lat]);

before(async () => {
  db = new PGlite();
  await db.exec(SUPABASE);
  const run = (file: string) => db.exec(readFileSync(new URL(`../../supabase/${file}`, import.meta.url), 'utf8'));
  await run('schema.sql');
  await run('profiles.sql');
  // Somebody will run it twice.
  await run('profiles.sql');
  await run('doodles.sql');
  await run('doodles.sql');
  await run('limits.sql');
  await run('limits.sql');
});
after(() => db.close());

beforeEach(async () => {
  await db.exec('delete from auth.users; delete from storage.objects; delete from linger.report');
  for (const [id, name] of [[ANA, 'ana'], [BEN, 'ben'], [CAT, 'cat']] as const) {
    await db.query('insert into auth.users values ($1)', [id]);
    await call(id, 'set_username($1)', [name]);
  }
});

describe('access', () => {
  test('nothing works signed out, and no table can be read directly', async () => {
    await expect(call(null, 'friends_overview()')).rejects.toThrow('permission denied');
    await expect(call(null, 'nearby_people(1, 1)')).rejects.toThrow('permission denied');
    await expect(as(ANA, 'select * from linger.profile')).rejects.toThrow('permission denied');
    await expect(call(ANA, 'linger.part($1, $2)', [BEN, CAT])).rejects.toThrow('permission denied');
  });

  test('every public function is closed to people who are signed out', async () => {
    const { rows } = await db.query(
      `select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
       and has_function_privilege('anon', p.oid, 'execute')`,
    );
    expect(rows).toEqual([]);
  });
});

describe('usernames', () => {
  test('are unique, tidied and checked', async () => {
    expect(await call(BEN, 'set_username($1)', [' ANA '])).toBe('taken');
    expect(await call(BEN, 'set_username($1)', ['no spaces'])).toBe('invalid');
    expect(await call(BEN, 'set_username($1)', ['Ben_2'])).toBe('ok');
    expect(await call(BEN, 'friends_overview()')).toMatchObject({ username: 'ben_2' });
  });
});

describe('friends', () => {
  test('a request has to be accepted by the other person', async () => {
    expect(await call(ANA, 'request_friend($1)', ['BEN'])).toBe('sent');
    await call(ANA, 'answer_friend($1, true)', [BEN]);
    expect(await call(ANA, 'friends_overview()')).toMatchObject({ friends: [], outgoing: [{ username: 'ben' }] });
    expect(await call(BEN, 'friends_overview()')).toMatchObject({ incoming: [{ username: 'ana' }] });
    await call(BEN, 'answer_friend($1, true)', [ANA]);
    expect(await call(ANA, 'friends_overview()')).toMatchObject({ friends: [{ id: BEN, username: 'ben' }], outgoing: [] });
  });

  test('two requests to each other make a friendship', async () => {
    await call(ANA, 'request_friend($1)', ['ben']);
    expect(await call(BEN, 'request_friend($1)', ['ana'])).toBe('accepted');
    expect(await call(ANA, 'request_friend($1)', ['ben'])).toBe('already');
  });

  test('blocking ends the friendship and hides you from them', async () => {
    await befriend(ANA, BEN, 'ben', 'ana');
    await share([BEN]);
    await call(ANA, 'block_person($1)', [BEN]);
    expect(await call(BEN, 'friends_overview()')).toMatchObject({ friends: [], blocked: [] });
    expect(await call(BEN, 'request_friend($1)', ['ana'])).toBe('not_found');
    expect(await as(BEN, 'select * from friend_places()')).toEqual([]);
    await call(ANA, 'unblock_person($1)', [BEN]);
    expect(await call(BEN, 'request_friend($1)', ['ana'])).toBe('sent');
  });
});

describe('profiles', () => {
  test('friends see each other’s, and others only what someone looks like', async () => {
    await call(ANA, 'set_avatar($1)', ['12ab00000']);
    await call(ANA, 'set_about($1)', ['  Likes piers ']);
    expect(await call(ANA, 'friends_overview()')).toMatchObject({ avatar: '12ab00000', about: 'Likes piers' });
    await call(ANA, 'request_friend($1)', ['ben']);
    const seen = { id: ANA, username: 'ana', avatar: '12ab00000' };
    expect((await call(BEN, 'friends_overview()') as { incoming: unknown }).incoming).toEqual([seen]);
    expect(await as(CAT, 'select * from nearby_people(51, 0)')).toEqual([]);
    await as(ANA, 'select * from nearby_people(51, 0)');
    expect(await as(CAT, 'select * from nearby_people(51, 0)')).toEqual([seen]);
    await call(BEN, 'answer_friend($1, true)', [ANA]);
    expect((await call(BEN, 'friends_overview()') as { friends: unknown }).friends).toEqual([
      { ...seen, about: 'Likes piers', since: expect.any(Number) },
    ]);
  });

  test('nobody has chosen one at first, and only sensible ones are kept', async () => {
    expect(await call(ANA, 'friends_overview()')).toMatchObject({ avatar: null, about: null });
    for (const bad of ['', '<b>', 'a'.repeat(33), null]) {
      await expect(call(ANA, 'set_avatar($1)', [bad])).rejects.toThrow();
    }
    await expect(call(ANA, 'set_about($1)', ['a'.repeat(161)])).rejects.toThrow();
    await call(ANA, 'set_about($1)', ['hello']);
    await call(ANA, 'set_about($1)', ['  ']);
    expect(await call(ANA, 'friends_overview()')).toMatchObject({ about: null });
    await expect(call(null, "set_avatar('0')")).rejects.toThrow('permission denied');
  });
});

describe('nearby', () => {
  const look = (who: string, lat: number) => as(who, 'select * from nearby_people($1, 0)', [lat]);

  test('finds only people close by who are looking too, and says nothing about where', async () => {
    expect(await look(ANA, 51)).toEqual([]);
    expect(await look(BEN, 51 + STEP)).toEqual([{ id: ANA, username: 'ana', avatar: null }]);
    expect(await look(CAT, 51 + 10 * STEP)).toEqual([]);
    await call(ANA, 'stop_nearby()');
    expect(await look(BEN, 51 + STEP)).toEqual([]);
  });

  test('forgets people after 30 seconds, and leaves out friends and blocked people', async () => {
    await look(ANA, 51);
    await db.exec("update linger.nearby set seen_at = now() - interval '31 seconds'");
    expect(await look(BEN, 51)).toEqual([]);
    expect(await look(ANA, 51)).toHaveLength(1);
    await call(ANA, 'block_person($1)', [BEN]);
    expect(await look(ANA, 51)).toEqual([]);
    await call(ANA, 'unblock_person($1)', [BEN]);
    await befriend(ANA, BEN, 'ben', 'ana');
    expect(await look(ANA, 51)).toEqual([]);
  });

  test('gives away no more than a rough area, wherever someone asks from', async () => {
    // Standing anywhere in the same area, Ana is found from exactly the same spots.
    const found = async (at: number) => {
      await look(ANA, at);
      const seen: boolean[] = [];
      for (let i = -30; i <= 30; i += 5) {
        await db.exec('delete from linger.nearby_use');
        seen.push((await look(BEN, 51 + i * STEP / 10)).length > 0);
      }
      return seen;
    };
    const cell = Math.round(51 / 0.0007) * 0.0007;
    const seen = await found(cell - 0.0003);
    expect(seen).toContain(true);
    expect(seen).toContain(false);
    expect(await found(cell + 0.0003)).toEqual(seen);
  });

  test('always finds two people who stand together', async () => {
    for (let i = 0; i < 40; i++) {
      await db.exec('delete from linger.nearby_use');
      const [lat, lon] = [37.5 + i * 0.000137, 127 + i * 0.000191];
      await as(ANA, 'select * from nearby_people($1, $2)', [lat, lon]);
      // About 45 m away.
      expect(await as(BEN, 'select * from nearby_people($1, $2)', [lat + 0.0003, lon + 0.0003])).toHaveLength(1);
    }
  });

  test('stops someone who looks from spot after spot, but not someone who stays', async () => {
    for (let i = 0; i < 100; i++) await look(BEN, 51 + (i % 2) * 0.0004);
    for (let i = 0; i < 60; i++) await look(ANA, 40 + i * 0.01);
    await expect(look(ANA, 45)).rejects.toThrow('too_many_spots');
    await call(ANA, 'stop_nearby()');
    await expect(look(ANA, 45)).rejects.toThrow('too_many_spots');
    await db.exec("update linger.nearby_use set since = now() - interval '25 hours'");
    expect(await look(ANA, 45)).toEqual([]);
  });
});

describe('storage', () => {
  const add = (who: string, name: string, size: number) =>
    as(who, "insert into storage.objects (bucket_id, name, metadata) values ('memories', $1, $2)", [`${who}/${name}`, { size }]);

  test('has a limit for each person, and room again after removing something', async () => {
    const limit = 200 * 1024 * 1024;
    expect(Number(await call(ANA, 'storage_left()'))).toBe(limit);
    await add(ANA, 'a/media.jpg', limit - 1);
    expect(Number(await call(ANA, 'storage_left()'))).toBe(1);
    await add(ANA, 'b/media.jpg', 10);
    expect(Number(await call(ANA, 'storage_left()'))).toBe(0);
    await expect(add(ANA, 'c/media.jpg', 1)).rejects.toThrow('row-level security');
    await add(BEN, 'a/media.jpg', 1);
    await as(ANA, 'delete from storage.objects where name = $1', [`${ANA}/a/media.jpg`]);
    await add(ANA, 'c/media.jpg', 1);
  });
});

describe('sharing', () => {
  beforeEach(() => befriend(ANA, BEN, 'ben', 'ana'));

  test('reaches only the chosen friends', async () => {
    expect(await share([BEN, CAT])).toBe(1);
    expect(await as(BEN, 'select * from friend_places()')).toEqual([
      { owner: ANA, username: 'ana', place_id: PLACE, name: 'Park', latitude: 51, longitude: 0, memories: 1 },
    ]);
    expect(await as(CAT, 'select * from friend_places()')).toEqual([]);
    await expect(open(CAT, 51)).rejects.toThrow('too_far');
  });

  test('content needs you to be there', async () => {
    await share([BEN]);
    await expect(open(BEN, 51 + STEP)).rejects.toThrow('too_far');
    await expect(as(BEN, 'select * from open_friend_place($1, $2, null, null)', [ANA, PLACE])).rejects.toThrow('too_far');
    expect(await open(BEN, 51 + STEP / 2)).toMatchObject([{ id: MEMORY, note: 'secret' }]);
  });

  test('files can be downloaded only after opening the place, and only for a while', async () => {
    const files = () => as(BEN, 'select name from storage.objects');
    await as(ANA, "insert into storage.objects (bucket_id, name) values ('memories', $1)", [memory().media_path]);
    await share([BEN]);
    expect(await files()).toEqual([]);
    await open(BEN, 51);
    expect(await files()).toHaveLength(1);
    expect(await as(CAT, 'select name from storage.objects')).toEqual([]);
    await db.exec("update linger.recipient set opened_at = now() - interval '16 minutes'");
    expect(await files()).toEqual([]);
  });

  test('nobody can add or remove files in someone else’s folder', async () => {
    await expect(
      as(BEN, "insert into storage.objects (bucket_id, name) values ('memories', $1)", [`${ANA}/x/media.jpg`]),
    ).rejects.toThrow('row-level security');
    await as(ANA, "insert into storage.objects (bucket_id, name) values ('memories', $1)", [memory().media_path]);
    await as(BEN, 'delete from storage.objects');
    expect((await db.query('select * from storage.objects')).rows).toHaveLength(1);
  });

  test('nobody can change, or borrow the files of, someone else’s memory', async () => {
    await share([BEN]);
    await expect(share([ANA], { note: 'changed' }, BEN)).rejects.toThrow('not_yours');
    await expect(share([ANA], { id: person(7) }, BEN)).rejects.toThrow('bad_path');
    await call(BEN, 'remove_memories($1)', [MEMORY]);
    expect(await as(BEN, 'select * from friend_places()')).toHaveLength(1);
  });

  test('sharing again updates it and takes it away from people left out', async () => {
    await share([BEN]);
    await share([BEN], { note: 'new', latitude: 52 });
    expect(await open(BEN, 52)).toMatchObject([{ note: 'new' }]);
    expect(await share([])).toBe(0);
    expect(await as(BEN, 'select * from friend_places()')).toEqual([]);
  });

  test('ends when the friendship does, or when unshared', async () => {
    await share([BEN]);
    await call(BEN, 'remove_friend($1)', [ANA]);
    expect(await as(BEN, 'select * from friend_places()')).toEqual([]);
    await befriend(ANA, BEN, 'ben', 'ana');
    await share([BEN]);
    await call(ANA, 'remove_memories()');
    expect(await as(BEN, 'select * from friend_places()')).toEqual([]);
  });

  test('hiding and reporting remove it from your map for good', async () => {
    await share([BEN]);
    await call(BEN, 'report_memory($1)', [MEMORY]);
    await call(CAT, 'report_memory($1)', [MEMORY]);
    await share([BEN], { note: 'edited' });
    expect(await as(BEN, 'select * from friend_places()')).toEqual([]);
    expect((await db.query('select reporter, note from linger.report')).rows).toEqual([{ reporter: BEN, note: 'secret' }]);
  });

  test('a reported photo stays until the report is dealt with, and can be reported once', async () => {
    const files = async () => (await db.query('select name from storage.objects')).rows;
    for (const path of [memory().media_path, memory().thumbnail_path]) {
      await as(ANA, "insert into storage.objects (bucket_id, name) values ('memories', $1)", [path]);
    }
    await share([BEN]);
    await call(BEN, 'report_memory($1)', [MEMORY]);
    await call(BEN, 'report_memory($1)', [MEMORY]);
    expect((await db.query('select id from linger.report')).rows).toHaveLength(1);
    await as(ANA, 'delete from storage.objects');
    await call(ANA, 'remove_memories()');
    expect(await files()).toEqual([{ name: memory().media_path }]);
    await db.exec('delete from linger.report');
    await as(ANA, 'delete from storage.objects');
    expect(await files()).toEqual([]);
  });

  test('dates no phone can show are refused', async () => {
    for (const captured_at of [9e15, -9e15]) {
      await expect(share([BEN], { captured_at })).rejects.toThrow('saved_memory_date');
    }
  });

  test('deleting an account removes everything of theirs', async () => {
    await share([BEN]);
    await call(ANA, 'delete_account()');
    expect(await call(BEN, 'friends_overview()')).toMatchObject({ friends: [] });
    expect(await as(BEN, 'select * from friend_places()')).toEqual([]);
  });
});

describe('drawings', () => {
  const doodle = '1.1c.1c;s000101';
  beforeEach(() => befriend(ANA, BEN, 'ben', 'ana'));

  test('reach a friend who is at the place, and nobody further off', async () => {
    await share([BEN], { doodle });
    await expect(open(BEN, 51 + STEP)).rejects.toThrow('too_far');
    expect(await open(BEN, 51)).toMatchObject([{ doodle }]);
    expect(JSON.stringify(await as(BEN, 'select * from friend_places()'))).not.toContain(doodle);
    await expect(call(null, 'open_friend_place($1, $2, 51, 0)', [ANA, PLACE])).rejects.toThrow('permission denied');
  });

  test('are backed up', async () => {
    await share([], { doodle, details: {} }, ANA, true);
    expect(await call(ANA, 'my_backup()')).toMatchObject([{ doodle }]);
  });

  test('are removed by saving without one, as older versions of the app do', async () => {
    await share([BEN], { doodle });
    await share([BEN]);
    expect(await open(BEN, 51)).toMatchObject([{ doodle: null }]);
  });

  test('are kept with a report', async () => {
    await share([BEN], { doodle });
    await call(BEN, 'report_memory($1)', [MEMORY]);
    await call(ANA, 'remove_memories()');
    expect((await db.query('select doodle from linger.report')).rows).toEqual([{ doodle }]);
  });

  test('can only be so long', async () => {
    await expect(share([BEN], { doodle: 'a'.repeat(20001) })).rejects.toThrow('check constraint');
  });
});

describe('backup', () => {
  const details = { saved_at: 5, latitude: 51.0001, asset: 'photo-1' };
  beforeEach(() => befriend(ANA, BEN, 'ben', 'ana'));

  test('is only for its owner', async () => {
    expect(await share([], { details }, ANA, true)).toBe(0);
    expect(await call(ANA, 'my_backup()')).toMatchObject([{ id: MEMORY, note: 'secret', details, people: [] }]);
    expect(await call(ANA, 'friends_overview()')).toMatchObject({ backup: 1 });
    expect(await call(BEN, 'my_backup()')).toEqual([]);
    expect(await call(BEN, 'friends_overview()')).toMatchObject({ backup: 0 });
    expect(await as(BEN, 'select * from friend_places()')).toEqual([]);
    await expect(open(BEN, 51)).rejects.toThrow('too_far');
    await expect(call(null, 'my_backup()')).rejects.toThrow('permission denied');
  });

  test('a shared memory can be backed up too, without its details reaching friends', async () => {
    await share([BEN], { details }, ANA, true);
    expect(await call(ANA, 'my_backup()')).toMatchObject([{ people: [BEN] }]);
    expect(JSON.stringify(await open(BEN, 51))).not.toContain('photo-1');
    await share([], { details }, ANA, true);
    expect(await as(BEN, 'select * from friend_places()')).toEqual([]);
    expect(await call(ANA, 'my_backup()')).toHaveLength(1);
  });

  test('turning it off keeps what is shared and forgets the details', async () => {
    await share([BEN], { details }, ANA, true);
    await share([BEN], { details });
    expect(await call(ANA, 'my_backup()')).toEqual([]);
    expect((await db.query('select details from linger.saved_memory')).rows).toEqual([{ details: null }]);
    expect(await as(BEN, 'select * from friend_places()')).toHaveLength(1);
  });

  test('survives the end of a friendship', async () => {
    await share([BEN], { details }, ANA, true);
    await call(ANA, 'block_person($1)', [BEN]);
    expect(await call(ANA, 'my_backup()')).toMatchObject([{ id: MEMORY, people: [] }]);
  });

  test('files are listed only for their owner, even without a memory', async () => {
    const other = `${ANA}/${person(7)}/media.jpg`;
    for (const name of [memory().media_path, other]) {
      await as(ANA, "insert into storage.objects (bucket_id, name) values ('memories', $1)", [name]);
    }
    await share([BEN], {}, ANA, true);
    await open(BEN, 51);
    expect(await call(ANA, 'my_files()')).toHaveLength(2);
    expect(await call(ANA, 'my_files($1)', [person(7)])).toEqual([other]);
    expect(await call(BEN, 'my_files()')).toEqual([]);
  });
});
