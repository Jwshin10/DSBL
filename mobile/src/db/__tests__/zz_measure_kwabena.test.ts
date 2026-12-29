import * as areas from '../areas';
import * as decisions from '../decisions';
import * as friendsDb from '../friends';
import * as memories from '../memories';
import * as places from '../places';
import { getSetting, setSetting } from '../settings';
import * as spots from '../spots';
import { memoryDb } from '../testing';
import type { Db } from '../types';

const PLACES = 1000;
const MEMORIES = 5000;
const ASSETS = 20000;

function seed(db: Db) {
  const doodle = 'x'.repeat(2000);
  db.transaction(() => {
    for (let i = 0; i < PLACES; i++) {
      places.insertPlace(db, { id: `p${i}`, name: i % 10 ? `Place ${i}` : null, latitude: 35 + i / 1000, longitude: 139, createdAt: i });
    }
    for (let i = 0; i < MEMORIES; i++) {
      memories.insertMemory(db, {
        id: `m${i}`, kind: 'photo', capturedAt: i * 1000, timeZoneID: 'Asia/Tokyo', latitude: 35, longitude: 139,
        horizontalAccuracy: 5, locationSource: 'currentLocation', heading: 10, note: 'A note about this '.repeat(5),
        mediaFilename: `m${i}.jpg`, thumbnailFilename: `m${i}-thumb.jpg`, sourceAssetID: `a${i}`, savedAt: i,
        placeID: `p${i % PLACES}`, doodle: i % 5 ? null : doodle,
      });
      friendsDb.setSharePeople(db, 'me', `m${i}`, []);
    }
    for (let i = 0; i < ASSETS; i++) {
      db.run(
        `INSERT INTO assetDecision (assetID, decision, decidedAt, capturedAt, latitude, longitude) VALUES (?, ?, 0, ?, 35, 139)`,
        [`a${i}`, i % 4 === 0 ? 'saved' : i % 7 === 0 ? 'skipped' : 'pending', i * 600000],
      );
    }
  });
}

it('plans and times', () => {
  const real = memoryDb();
  seed(real);
  const seen = new Map<string, unknown[]>();
  const spy = <A extends unknown[], R>(f: (sql: string, ...rest: A) => R) =>
    (sql: string, ...rest: A) => { seen.set(sql, (rest[0] as unknown[]) ?? []); return f(sql, ...rest); };
  const db: Db = { ...real, run: spy(real.run), all: spy(real.all) as Db['all'], first: spy(real.first) as Db['first'] };

  const cases: [string, () => unknown][] = [
    ['getMemory', () => memories.getMemory(db, 'm5')],
    ['allMemories', () => memories.allMemories(db)],
    ['sharedMemories', () => memories.sharedMemories(db, 'me')],
    ['memoryCount', () => memories.memoryCount(db)],
    ['memoriesAt', () => memories.memoriesAt(db, 'p5')],
    ['lastSavedAt', () => memories.lastSavedAt(db, 'p5')],
    ['lastSaves', () => memories.lastSaves(db)],
    ['allFiles', () => memories.allFiles(db)],
    ['savedSince', () => memories.savedSince(db, MEMORIES - 10)],
    ['allPlaces', () => places.allPlaces(db)],
    ['getPlace', () => places.getPlace(db, 'p1')],
    ['placeSummaries', () => places.placeSummaries(db)],
    ['deleteEmptyPlaces', () => places.deleteEmptyPlaces(db)],
    ['pendingAssets', () => decisions.pendingAssets(db)],
    ['pendingAssets1000', () => decisions.pendingAssets(db, 1000)],
    ['assetsBetween', () => decisions.assetsBetween(db, 6000 * 600000, 6000 * 600000 + 4 * 3600000)],
    ['knownAssets', () => decisions.knownAssets(db, Array.from({ length: 200 }, (_, i) => `a${i}`))],
    ['dropPending', () => decisions.dropPending(db, ['none'])],
    ['ignoredAreas', () => areas.ignoredAreas(db)],
    ['getSpots', () => spots.getSpots(db, ['m1', 'm2'])],
    ['getSetting', () => getSetting(db, 'onboarded')],
    ['setSetting', () => setSetting(db, 'onboarded', true)],
    ['friendPlaces', () => friendsDb.friendPlaces(db)],
    ['getFriendPlace', () => friendsDb.getFriendPlace(db, 'x')],
    ['sharesOf', () => friendsDb.sharesOf(db, 'me')],
    ['placedSharesOf', () => friendsDb.placedSharesOf(db, 'me')],
    ['placedSharesWith', () => friendsDb.placedSharesWith(db, 'me', 'f')],
    ['sharedPeople', () => friendsDb.sharedPeople(db, 'me')],
    ['getShare', () => friendsDb.getShare(db, 'me', 'm1')],
    ['deleteShare', () => friendsDb.deleteShare(db, 'me', 'none')],
    ['deletePlace', () => places.deletePlace(db, 'none')],
    ['deleteMemory', () => memories.deleteMemory(db, 'none')],
  ];
  const out: string[] = [];
  for (const [name, run] of cases) {
    seen.clear();
    const times: number[] = [];
    for (let i = 0; i < 7; i++) { const t = performance.now(); run(); times.push(performance.now() - t); }
    times.sort((a, b) => a - b);
    const plans = [...seen].map(([sql, params]) =>
      real.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, params as string[]).map((r) => r.detail).join(' | '));
    out.push(`${name.padEnd(18)} ${times[3]!.toFixed(2).padStart(8)} ms  ${plans.join(' ;; ')}`);
  }
  process.stdout.write(out.join('\n') + '\n');
}, 120000);
