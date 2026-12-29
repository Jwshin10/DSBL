import { addIgnoredArea, removeIgnoredArea } from '@/db/areas';
import { decide, pendingAssets } from '@/db/decisions';
import { getSetting, setSetting } from '@/db/settings';

import { createPending } from '../pending';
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
  const pending = () => pendingAssets(f.db).map((a) => a.assetID).sort();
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
  // Only hidden, so it can come back.
  expect(pending()).toEqual(['at-home', 'nowhere', 'photo', 'video', 'zero']);
  const shown = createPending(f.db);
  expect(shown().map((a) => a.assetID)).not.toContain('at-home');
  removeIgnoredArea(f.db, 'home');
  expect(shown().map((a) => a.assetID)).toContain('at-home');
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

test('finds old photos the user only now lets it see', async () => {
  const { f, scanner, add, pending } = setup();
  f.photos.accessLevel = 'limited';
  add('first');
  await scanner.run();
  f.clock.at += 5 * DAY;
  add('shared-later', { capturedAt: START - 10 * DAY, modifiedAt: START - 10 * DAY });
  await scanner.run();
  expect(pending()).toEqual(['first', 'shared-later']);
  f.photos.accessLevel = 'full';
  add('older', { capturedAt: START - 20 * DAY, modifiedAt: START - 20 * DAY });
  await scanner.run();
  expect(pending()).toEqual(['first', 'older', 'shared-later']);
});

test('looking less far back hides older photos, and further back shows them again', async () => {
  const { f, scanner, add } = setup();
  add('new');
  add('old', { capturedAt: START - 20 * DAY });
  await scanner.run();
  add('undated', { capturedAt: null });
  await scanner.run();
  const shown = createPending(f.db);
  const ids = () => shown().map((a) => a.assetID).sort();
  setSetting(f.db, 'lookBackFrom', START - 7 * DAY);
  expect(ids()).toEqual(['new', 'undated']);
  // The same list while nothing changes, whatever else is written.
  const before = shown();
  setSetting(f.db, 'preferGallery', true);
  expect(shown()).toBe(before);
  setSetting(f.db, 'lookBackFrom', START - 30 * DAY);
  expect(ids()).toEqual(['new', 'old', 'undated']);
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
