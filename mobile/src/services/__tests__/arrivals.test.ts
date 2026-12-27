import { offset } from '@/core/geo';
import { USER_CIRCLE } from '@/core/geofences';
import type { Coordinate } from '@/core/types';
import { getSetting, setSetting } from '@/db/settings';

import { createArrivals } from '../arrivals';
import { saveMemory } from '../saveMemory';
import { fakes } from '../testing';
import { deleteEverything, fillPlaceNames, removeStrayFiles } from '../upkeep';

const HOUR = 3_600_000;
const home = { latitude: 40.8, longitude: -73.97 };

async function setup(user: Coordinate = home) {
  const f = fakes();
  const where = { user };
  const arrivals = createArrivals({ ...f, position: async () => where.user });
  setSetting(f.db, 'arrivalAlerts', true);
  const save = (at: Coordinate) =>
    saveMemory(f, { kind: 'note', capturedAt: f.clock.at, at, locationSource: 'currentLocation', note: 'secret' });
  const wait = (ms: number) => void (f.clock.at += ms);
  return { f, arrivals, save, wait, where };
}

test('notifies once on coming back, without describing the memory', async () => {
  const { f, arrivals, save, wait } = await setup();
  const { placeID } = await save(home);
  await arrivals.refresh();
  await arrivals.handle(placeID, 'enter', false); // iOS reporting that we're already inside
  expect(f.sent).toEqual([]);
  wait(HOUR);
  await arrivals.handle(placeID, 'exit', false);
  wait(13 * HOUR);
  await arrivals.handle(placeID, 'enter', false);
  expect(f.sent).toEqual([{ id: placeID, name: 'Riverside Park' }]);
  // Out and back the next day.
  await arrivals.handle(placeID, 'exit', false);
  wait(24 * HOUR);
  await arrivals.handle(placeID, 'enter', false);
  expect(f.sent).toHaveLength(1);
});

test('a relaunch in the background repeating states does not reset the away clock', async () => {
  const { f, arrivals, save, wait } = await setup();
  const { placeID } = await save(home);
  await arrivals.refresh();
  await arrivals.handle(placeID, 'enter', false);
  wait(HOUR);
  await arrivals.handle(placeID, 'exit', false);
  wait(11 * HOUR);
  await arrivals.handle(placeID, 'exit', false);
  wait(2 * HOUR);
  await arrivals.handle(placeID, 'enter', false);
  expect(f.sent).toHaveLength(1);
});

test('a memory saved from afar counts as away from then on', async () => {
  const { f, arrivals, save, wait } = await setup(offset(home, 5000, 0));
  const { placeID } = await save(home);
  await arrivals.refresh();
  await arrivals.handle(placeID, 'exit', false);
  wait(13 * HOUR);
  await arrivals.handle(placeID, 'enter', false);
  expect(f.sent).toHaveLength(1);
});

test('stays quiet while the app is open or alerts are off', async () => {
  const { f, arrivals, save, wait } = await setup(offset(home, 5000, 0));
  const { placeID } = await save(home);
  await arrivals.refresh();
  await arrivals.handle(placeID, 'exit', false);
  wait(13 * HOUR);
  await arrivals.handle(placeID, 'enter', true);
  expect(f.sent).toEqual([]);
  setSetting(f.db, 'arrivalAlerts', false);
  await arrivals.refresh();
  expect(f.monitor.regions).toEqual([]);
});

test('two arrivals at once respect the daily limit of two', async () => {
  const { f, arrivals, save, wait } = await setup(offset(home, 50_000, 0));
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) ids.push((await save(offset(home, i * 100, 90))).placeID);
  await arrivals.refresh();
  for (const id of ids) await arrivals.handle(id, 'exit', false);
  wait(13 * HOUR);
  await Promise.all(ids.map((id) => arrivals.handle(id, 'enter', false)));
  expect(f.sent).toHaveLength(2);
});

test('leaving the user circle chooses again', async () => {
  const { f, arrivals, save, wait, where } = await setup();
  for (let i = 0; i < 25; i++) await save(offset(home, 1000 * (i + 1), 90));
  await arrivals.refresh();
  expect(f.monitor.regions).toHaveLength(20);
  const first = f.monitor.regions[0]!.identifier;
  where.user = offset(home, 30_000, 90);
  wait(HOUR);
  await arrivals.handle(USER_CIRCLE, 'exit', false);
  expect(f.monitor.regions).toHaveLength(20);
  expect(f.monitor.regions.map((r) => r.identifier)).not.toContain(first);
});

test('housekeeping: names, stray files and deleting everything', async () => {
  const { f, arrivals, save } = await setup();
  f.geocoder.online = false;
  await save(home);
  expect(await fillPlaceNames(f.db, f.geocoder)).toBe(false);
  f.geocoder.online = true;
  expect(await fillPlaceNames(f.db, f.geocoder)).toBe(true);
  expect(f.db.first('SELECT name FROM place')).toMatchObject({ name: 'Riverside Park' });

  const { mediaFilename } = await f.media.store();
  await saveMemory(f, {
    kind: 'photo', capturedAt: f.clock.at, at: home, locationSource: 'userPicked', media: { kind: 'photo', uri: 'x' },
  });
  removeStrayFiles(f.db, f.media);
  expect(f.media.files.size).toBe(2);
  expect(f.media.files.has(mediaFilename)).toBe(false);

  await arrivals.refresh();
  await deleteEverything(f);
  expect(f.media.files.size).toBe(0);
  expect(f.monitor.regions).toEqual([]);
  expect(getSetting(f.db, 'onboarded')).toBe(false);
  for (const table of ['memory', 'place', 'assetDecision', 'ignoredArea', 'setting']) {
    expect(f.db.first<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n).toBe(0);
  }
});
