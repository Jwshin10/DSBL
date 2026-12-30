import { writeDoodle } from '@/core/doodle';
import { offset } from '@/core/geo';

import { CancelledError, type AreaDescription } from '../ports';
import { saveMemory, type SaveInput } from '../saveMemory';
import { fakes, START } from '../testing';

const park = { latitude: 40.8, longitude: -73.97 };
const photo: SaveInput = {
  kind: 'photo', capturedAt: START - 1000, at: park, locationSource: 'photoMetadata',
  media: { kind: 'photo', uri: 'file:///a.heic' }, sourceAssetID: 'asset-1',
};
const wait = () => new Promise((r) => setTimeout(r, 5));
const count = (f: ReturnType<typeof fakes>, table: string) =>
  f.db.first<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n;

test('stores the file, the place and the record', async () => {
  const f = fakes();
  const result = await saveMemory(f, photo);
  expect(result.isNewPlace).toBe(true);
  expect(f.media.files.size).toBe(2);
  expect(f.db.first('SELECT name FROM place')).toMatchObject({ name: 'Riverside Park' });
  expect(f.db.first('SELECT * FROM memory')).toMatchObject({
    kind: 'photo', timeZoneID: 'America/New_York', placeID: result.placeID,
  });
  expect(f.db.first('SELECT decision FROM assetDecision')).toMatchObject({ decision: 'saved' });
});

test('joins a place 6 m away, but not 8 m away', async () => {
  const f = fakes();
  const first = await saveMemory(f, photo);
  const near = await saveMemory(f, { ...photo, at: offset(park, 6, 0) });
  const far = await saveMemory(f, { ...photo, at: offset(park, 8, 180) });
  expect(near.placeID).toBe(first.placeID);
  expect(far.isNewPlace).toBe(true);
});

test('works offline, with the phone’s time zone and no name', async () => {
  const f = fakes();
  f.geocoder.online = false;
  await saveMemory(f, photo);
  expect(f.db.first('SELECT name FROM place')).toMatchObject({ name: null });
  expect(f.db.first('SELECT timeZoneID FROM memory')).toMatchObject({ timeZoneID: 'Europe/London' });
});

test('copies the media while the name is still being looked up', async () => {
  const f = fakes();
  let answer = (_: AreaDescription | null) => {};
  f.geocoder.describe = () => new Promise((resolve) => (answer = resolve));
  const saving = saveMemory(f, photo);
  await wait();
  expect(f.media.files.size).toBe(2);
  expect(count(f, 'memory')).toBe(0);
  answer({ name: 'Pier', timeZoneID: null });
  await saving;
  expect(f.db.first('SELECT name FROM place')).toMatchObject({ name: 'Pier' });
});

describe('what the camera made', () => {
  const taken: SaveInput = { ...photo, media: { kind: 'photo', uri: 'file:///taken.jpg', temporary: true } };

  test('is removed once the memory is saved', async () => {
    const f = fakes();
    await saveMemory(f, taken);
    expect(f.media.discarded).toEqual(['file:///taken.jpg']);
  });

  test('is still there to try again after cancelling or failing', async () => {
    const f = fakes();
    f.geocoder.describe = () => new Promise(() => {});
    const abort = new AbortController();
    const saving = saveMemory(f, taken, abort.signal);
    await wait();
    abort.abort();
    await expect(saving).rejects.toBeInstanceOf(CancelledError);
    f.media.fail = new Error('disk full');
    await expect(saveMemory(f, taken)).rejects.toThrow('disk full');
    expect(f.media.files.size).toBe(0);
    expect(f.media.discarded).toEqual([]);
  });
});

describe('leaves nothing behind', () => {
  test('when the copy fails', async () => {
    const f = fakes();
    f.media.fail = new Error('disk full');
    await expect(saveMemory(f, photo)).rejects.toThrow('disk full');
    expect([count(f, 'memory'), count(f, 'place'), count(f, 'assetDecision')]).toEqual([0, 0, 0]);
  });

  test('when the record fails', async () => {
    const f = fakes();
    f.db.exec(`CREATE TRIGGER no BEFORE INSERT ON memory BEGIN SELECT RAISE(ABORT, 'no'); END`);
    await expect(saveMemory(f, photo)).rejects.toThrow('no');
    expect([count(f, 'memory'), count(f, 'place')]).toEqual([0, 0]);
    expect(f.media.files.size).toBe(0);
  });

  test('when cancelled during a slow copy that finishes later', async () => {
    const f = fakes();
    let finish = () => {};
    f.media.gate = () => new Promise<void>((resolve) => (finish = resolve));
    const abort = new AbortController();
    const saving = saveMemory(f, photo, abort.signal);
    await wait();
    abort.abort();
    await expect(saving).rejects.toBeInstanceOf(CancelledError);
    finish();
    await wait();
    expect(f.media.files.size).toBe(0);
    expect(count(f, 'memory')).toBe(0);
  });
});

test.each([
  ['no location', { at: { latitude: 0, longitude: 0 } }],
  ['a future date', { capturedAt: START + 86_400_000 }],
  ['no media', { media: undefined }],
])('refuses a photo with %s', async (_, change) => {
  const f = fakes();
  await expect(saveMemory(f, { ...photo, ...change })).rejects.toThrow();
  expect(f.media.files.size).toBe(0);
});

test('a new memory has nothing drawn on it', async () => {
  const f = fakes();
  const { memoryID } = await saveMemory(f, photo);
  expect(f.db.first('SELECT doodle FROM memory WHERE id = ?', [memoryID])).toEqual({ doodle: null });
});

test('keeps what was drawn before saving, and drops what can’t be read', async () => {
  const f = fakes();
  const doodle = writeDoodle({ width: 10, height: 10, marks: [{ kind: 'stroke', colour: 0, brush: 0, points: [{ x: 1, y: 1 }] }] });
  const drawn = (id: string) => f.db.first('SELECT doodle FROM memory WHERE id = ?', [id]);
  const kept = await saveMemory(f, { ...photo, doodle });
  expect(drawn(kept.memoryID)).toEqual({ doodle });
  const dropped = await saveMemory(f, { ...photo, sourceAssetID: 'asset-2', doodle: 'nonsense' });
  expect(drawn(dropped.memoryID)).toEqual({ doodle: null });
});
