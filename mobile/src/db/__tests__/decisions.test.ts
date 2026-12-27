import { offset } from '@/core/geo';
import type { Coordinate, FoundAsset } from '@/core/types';

import { addPending, decide, pendingAssets, pendingNear, stillPending } from '../decisions';
import { memoryDb } from '../testing';

const NOW = 1_700_000_000_000;
const DAY = 86_400_000;
const river = { latitude: 37.52, longitude: 126.93 };
const asset = (assetID: string, capturedAt: number | null, at: Coordinate | null): FoundAsset => ({
  assetID, kind: 'photo', capturedAt, latitude: at?.latitude ?? null, longitude: at?.longitude ?? null,
  durationMs: null, pixelWidth: null, pixelHeight: null,
});
const near = (db: ReturnType<typeof memoryDb>, at = river) =>
  pendingNear(db, at, 75, NOW - 30 * DAY).map((a) => a.assetID).sort();

test('old photos are found by where they were taken, recent ones by when', () => {
  const db = memoryDb();
  addPending(db, [
    asset('old-here', NOW - 900 * DAY, offset(river, 60, 45)),
    asset('old-corner', NOW - 900 * DAY, { latitude: river.latitude + 0.0006, longitude: river.longitude + 0.0008 }),
    asset('old-away', NOW - 900 * DAY, offset(river, 90, 0)),
    asset('old-nowhere', NOW - 900 * DAY, null),
    asset('new-here', NOW - DAY, river),
  ], NOW);
  expect(near(db)).toEqual(['old-here']);
  expect(pendingAssets(db, NOW - 30 * DAY).map((a) => a.assetID)).toEqual(['new-here']);
});

test('answered ones are not offered again', () => {
  const db = memoryDb();
  addPending(db, ['a', 'b', 'c'].map((id) => asset(id, NOW - 400 * DAY, river)), NOW);
  decide(db, ['a'], 'saved', NOW);
  decide(db, ['b'], 'skipped', NOW);
  expect(near(db)).toEqual(['c']);
  expect(stillPending(db, ['a', 'b', 'c', 'unknown'])).toEqual(['c']);
});

test('works across the 180° meridian', () => {
  const db = memoryDb();
  addPending(db, [asset('a', 0, { latitude: 0.5, longitude: -179.9999 })], NOW);
  expect(near(db, { latitude: 0.5, longitude: 179.9999 })).toEqual(['a']);
});
