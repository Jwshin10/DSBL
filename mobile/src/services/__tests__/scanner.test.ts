import { addIgnoredArea } from '@/db/areas';
import { decide, pendingAssets, pendingNear } from '@/db/decisions';
import { getSetting, setSetting } from '@/db/settings';

import { createScanner } from '../scanner';
import { fakes, START } from '../testing';

const DAY = 86_400_000;
const park = { latitude: 40.8, longitude: -73.97 };

function setup() {
  const f = fakes();
  const scanner = createScanner({ ...f, onFound: () => undefined });
  const add = (assetID: string, extra: object = {}) =>
    f.photos.library.set(assetID, {
      assetID, mediaType: 'image', mediaSubtypes: [], capturedAt: START - DAY, modifiedAt: START - DAY,
      at: park, durationMs: null, pixelWidth: 1, pixelHeight: 1, ...extra,
    });
  /** What the Suggestions screen lists. */
  const pending = () => pendingAssets(f.db, getSetting(f.db, 'lookBackFrom') ?? 0).map((a) => a.assetID).sort();
  setSetting(f.db, 'lookBackFrom', START - 30 * DAY);
  return { f, scanner, add, pending };
}

test('does nothing before the user has chosen, or without access', async () => {
  const { f, scanner, add, pending } = setup();
  add('a');
  setSetting(f.db, 'lookBackFrom', null);
  await scanner.run();
  setSetting(f.db, 'lookBackFrom', 0);
  f.photos.accessLevel = 'denied';
  await scanner.run();
  expect(pending()).toEqual([]);
  expect(getSetting(f.db, 'lastScanAt')).toBeNull();
});

test('finds photos and videos, and leaves the rest out', async () => {
  const { f, scanner, add, pending } = setup();
  addIgnoredArea(f.db, { id: 'home', name: 'Home', latitude: 10, longitude: 10, radius: 150 });
  add('photo');
  add('video', { mediaType: 'video' });
  add('nowhere', { at: null });
  add('zero', { at: { latitude: 0, longitude: 0 } });
  add('screenshot', { mediaSubtypes: ['screenshot'] });
  add('recording', { mediaType: 'video', mediaSubtypes: ['screenRecording'] });
  add('at-home', { at: { latitude: 10, longitude: 10.0005 } });
  add('old', { capturedAt: START - 31 * DAY });
  await scanner.run();
  expect(pending()).toEqual(['nowhere', 'photo', 'video', 'zero']);
  expect(pendingAssets(f.db).find((a) => a.assetID === 'zero')!.latitude).toBeNull();
});

test('rescanning never suggests an answered photo', async () => {
  const { f, scanner, add, pending } = setup();
  add('saved');
  add('skipped');
  add('waiting');
  await scanner.run();
  decide(f.db, ['saved'], 'saved', START);
  decide(f.db, ['skipped'], 'skipped', START);
  // Even if it was edited since.
  add('skipped', { modifiedAt: START + DAY });
  f.clock.at += DAY;
  await scanner.run();
  setSetting(f.db, 'lastScanAt', null);
  await scanner.run();
  expect(pending()).toEqual(['waiting']);
});

test('later scans use the modified date, minus a day', async () => {
  const { f, scanner, add, pending } = setup();
  await scanner.run();
  expect(getSetting(f.db, 'lastScanAt')).toBe(START);
  // An older photo that has only now arrived, e.g. from iCloud.
  add('late', { capturedAt: START - 20 * DAY, modifiedAt: START - DAY / 2 });
  add('unchanged', { modifiedAt: START - 2 * DAY });
  add('too-old', { capturedAt: START - 40 * DAY, modifiedAt: START });
  await scanner.run();
  expect(pending()).toEqual(['late']);
});

test('forgets pending photos deleted from the library', async () => {
  const { f, scanner, add, pending } = setup();
  add('a');
  add('b');
  await scanner.run();
  f.photos.library.delete('a');
  await scanner.run();
  expect(pending()).toEqual(['b']);
});

test('reads a big library in pages, locating only what might be suggested', async () => {
  const { f, scanner, add, pending } = setup();
  for (let i = 0; i < 1000; i++) add(`p${i}`, i % 2 ? { mediaSubtypes: ['screenshot'] } : {});
  await scanner.run();
  expect(pending()).toHaveLength(500);
  expect(f.photos.locationReads).toBe(500);
});

test('stops if everything is deleted during a scan', async () => {
  const { f, scanner, add, pending } = setup();
  add('a');
  const location = f.photos.location;
  f.photos.location = async (id) => {
    f.db.run('DELETE FROM setting');
    return location(id);
  };
  await scanner.run();
  expect(pending()).toEqual([]);
  expect(getSetting(f.db, 'lastScanAt')).toBeNull();
});

describe('older photos', () => {
  const near = (f: ReturnType<typeof fakes>) =>
    pendingNear(f.db, park, 75, getSetting(f.db, 'lookBackFrom')!).map((a) => a.assetID);

  test('are recorded but not suggested', async () => {
    const { f, scanner, add, pending } = setup();
    add('new');
    add('old', { capturedAt: START - 900 * DAY });
    await scanner.run();
    expect(pending()).toEqual(['new']);
    expect(near(f)).toEqual(['old']);
  });

  test('are found after an update, when an earlier version already scanned', async () => {
    const { f, scanner, add } = setup();
    add('old', { capturedAt: START - 900 * DAY, modifiedAt: START - 900 * DAY });
    setSetting(f.db, 'lastScanAt', START - DAY);
    await scanner.run();
    expect(near(f)).toEqual(['old']);
    // Only once.
    const reads = f.photos.locationReads;
    add('unchanged', { capturedAt: START - 900 * DAY, modifiedAt: START - 900 * DAY });
    await scanner.run();
    expect(f.photos.locationReads).toBe(reads);
  });

  test('are left out while turned off, and caught up with afterwards', async () => {
    const { f, scanner, add } = setup();
    await scanner.run();
    setSetting(f.db, 'oldPhotosHere', false);
    add('old', { capturedAt: START - 900 * DAY, modifiedAt: START });
    await scanner.run();
    expect(near(f)).toEqual([]);
    f.clock.at += 10 * DAY;
    await scanner.run();
    setSetting(f.db, 'oldPhotosHere', true);
    await scanner.run();
    expect(near(f)).toEqual(['old']);
  });

  test('are checked for deletion when asked, but not without access', async () => {
    const { f, scanner, add } = setup();
    add('old', { capturedAt: START - 900 * DAY });
    await scanner.run();
    f.photos.library.delete('old');
    f.photos.accessLevel = 'denied';
    await scanner.check(['old']);
    expect(near(f)).toEqual(['old']);
    f.photos.accessLevel = 'full';
    await scanner.check(['old']);
    expect(near(f)).toEqual([]);
  });
});
