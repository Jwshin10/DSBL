import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { getPlace, setPlaceName } from '@/db/places';
import { memoryDb } from '@/db/testing';

import { saveMemory, type SaveInput } from '../saveMemory';
import { fakes, START } from '../testing';
import { deleteEverything, fillPlaceNames, removeStrayFiles } from '../upkeep';

const photo: SaveInput = {
  kind: 'photo', capturedAt: START - 1000, at: { latitude: 40.8, longitude: -73.97 },
  locationSource: 'photoMetadata', media: { kind: 'photo', uri: 'file:///a.heic' },
  sourceAssetID: 'asset-1',
};

test('removes only files no memory uses', async () => {
  const f = fakes();
  await saveMemory(f, photo);
  const kept = [...f.media.files];
  f.media.files.add('half-saved.mov');
  removeStrayFiles(f.db, f.media);
  expect([...f.media.files]).toEqual(kept);
});

test('names places saved offline once there is a connection', async () => {
  const f = fakes();
  f.geocoder.online = false;
  await saveMemory(f, photo);
  expect(await fillPlaceNames(f.db, f.geocoder)).toBe(false);
  f.geocoder.online = true;
  expect(await fillPlaceNames(f.db, f.geocoder)).toBe(true);
  expect(f.db.first('SELECT name FROM place')).toMatchObject({ name: 'Riverside Park' });
});

test('somewhere without an address does not hold up the other places', async () => {
  const f = fakes();
  f.geocoder.online = false;
  const sea = await saveMemory(f, { ...photo, at: { latitude: 0.5, longitude: -30 } });
  const pier = await saveMemory(f, photo);
  const describe = async ({ latitude }: { latitude: number }) =>
    ({ name: latitude === 0.5 ? null : 'Pier', timeZoneID: null });
  expect(await fillPlaceNames(f.db, { ...f.geocoder, describe })).toBe(true);
  expect(getPlace(f.db, sea.placeID)!.name).toBeNull();
  expect(getPlace(f.db, pier.placeID)!.name).toBe('Pier');
});

test('delete everything leaves no records, files, geofences or notifications', async () => {
  const f = fakes();
  await saveMemory(f, photo);
  const stop = jest.fn(async () => undefined);
  const cancelAll = jest.fn(async () => undefined);
  await deleteEverything({
    db: f.db,
    media: f.media,
    monitor: { supported: true, hasPermission: async () => true, start: async () => undefined, stop },
    notifier: { arrival: async () => undefined, cancelAll },
  });
  for (const { name } of f.db.all<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
  )) {
    expect([name, f.db.first(`SELECT COUNT(*) AS n FROM ${name}`)]).toEqual([name, { n: 0 }]);
  }
  expect(f.media.files.size).toBe(0);
  expect(stop).toHaveBeenCalled();
  expect(cancelAll).toHaveBeenCalled();
});

test('a name typed while the address is being looked up stays', async () => {
  const f = fakes();
  f.geocoder.online = false;
  const { placeID } = await saveMemory(f, photo);
  let answer = (_: { name: string; timeZoneID: null }) => undefined as void;
  const filling = fillPlaceNames(f.db, {
    ...f.geocoder, describe: () => new Promise((resolve) => void (answer = resolve)),
  });
  setPlaceName(f.db, placeID, 'Home');
  answer({ name: '12 Elm Street', timeZoneID: null });
  expect(await filling).toBe(false);
  expect(getPlace(f.db, placeID)!.name).toBe('Home');
});

test('delete everything leaves no deleted text in the database files', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'linger-'));
  const db = memoryDb({ file: join(folder, 'app.db') });
  const holding = () =>
    readdirSync(folder).filter((name) => readFileSync(join(folder, name)).includes('TOPSECRETNOTE'));
  try {
    db.exec('PRAGMA journal_mode = WAL');
    const f = fakes();
    await saveMemory({ ...f, db }, { ...photo, kind: 'note', media: undefined, note: 'TOPSECRETNOTE' });
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    expect(holding()).not.toEqual([]);
    await deleteEverything({ ...f, db });
    expect(holding()).toEqual([]);
  } finally {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
