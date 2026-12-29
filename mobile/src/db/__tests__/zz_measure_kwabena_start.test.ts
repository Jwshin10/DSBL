import * as memories from '@/db/memories';
import * as places from '@/db/places';
import * as friendsDb from '@/db/friends';
import { setSetting } from '@/db/settings';
import { memoryDb } from '@/db/testing';

const log: { sql: string; rows: number; ms: number }[] = [];
let mockDb: ReturnType<typeof memoryDb>;
let listed = 0;

jest.mock('@/db/open', () => ({ openAppDatabase: () => mockDb }));
jest.mock('@/services/native/appearance', () => ({ applyAppearance: () => undefined }));
jest.mock('@/services/native/arrivals', () => ({
  localNotifier: {}, regionMonitor: { supported: true, hasPermission: async () => true, start: async () => undefined, stop: async () => undefined },
}));
jest.mock('@/services/native/backend', () => ({
  supabaseBackend: {
    configured: true, account: async () => 'me', overview: async () => ({ username: 'me', friends: [], incoming: [], outgoing: [], blocked: [], backup: 0 }),
    friendPlaces: async () => [], upload: async () => undefined, save: async () => undefined, remove: async () => undefined, clearDownloads: () => undefined,
  },
}));
jest.mock('@/services/native/geocoder', () => ({ appleGeocoder: { describe: async () => ({ name: null, timeZoneID: null }) } }));
jest.mock('@/services/native/location', () => ({
  location: { onFix: () => () => undefined, subscribe: () => () => undefined, getSnapshot: () => ({ fake: null, precise: true }), refresh: async () => undefined, start: async () => undefined, stop: () => undefined, position: async () => ({ latitude: 35, longitude: 139 }) },
}));
jest.mock('@/services/native/media', () => ({ mediaFiles: { list: () => mockFiles(), uri: (n: string) => n, remove: () => undefined } }));
jest.mock('@/services/native/photos', () => ({ photoLibrary: { access: async () => 'full', page: async () => [], exists: async () => true, onChange: () => () => undefined } }));
jest.mock('@/services/native/previews', () => ({ clearPreviews: () => undefined }));
jest.mock('@/services/native/system', () => ({ makeID: () => String(Math.random()), systemClock: { now: () => Date.now(), timeZone: () => 'UTC' } }));

function mockFiles() {
  const out: string[] = [];
  for (let i = 0; i < 5000; i++) out.push(`m${i}.jpg`, `m${i}-thumb.jpg`);
  listed += out.length;
  return out;
}

it('startup', async () => {
  const real = memoryDb();
  real.transaction(() => {
    for (let i = 0; i < 1000; i++) places.insertPlace(real, { id: `p${i}`, name: `Place ${i}`, latitude: 35 + i / 1000, longitude: 139, createdAt: i });
    for (let i = 0; i < 5000; i++) {
      memories.insertMemory(real, {
        id: `m${i}`, kind: 'photo', capturedAt: i * 1000, timeZoneID: 'Asia/Tokyo', latitude: 35, longitude: 139,
        horizontalAccuracy: 5, locationSource: 'currentLocation', heading: 10, note: 'A note about this '.repeat(5),
        mediaFilename: `m${i}.jpg`, thumbnailFilename: `m${i}-thumb.jpg`, sourceAssetID: `a${i}`, savedAt: i,
        placeID: `p${i % 1000}`, doodle: i % 5 ? null : 'x'.repeat(2000),
      });
      friendsDb.setSharePeople(real, 'me', `m${i}`, []);
    }
  });
  setSetting(real, 'onboarded', true);
  setSetting(real, 'arrivalAlerts', true);
  setSetting(real, 'lookBackFrom', 0);
  setSetting(real, 'backup', { accountID: 'me', restoring: false });
  setSetting(real, 'friends', { accountID: 'me', username: 'me', friends: [], incoming: [], outgoing: [], blocked: [], backup: 5000 });
  const timed = <R,>(sql: string, f: () => R): R => {
    const t = performance.now(); const r = f();
    log.push({ sql, ms: performance.now() - t, rows: Array.isArray(r) ? r.length : 1 });
    return r;
  };
  mockDb = { ...real,
    run: (sql, p) => timed(sql, () => real.run(sql, p)),
    all: <T,>(sql: string, p?: (string | number | null)[]) => timed(sql, () => real.all<T>(sql, p)),
    first: <T,>(sql: string, p?: (string | number | null)[]) => timed(sql, () => real.first<T>(sql, p)),
  };

  const out: string[] = [];
  const report = (name: string, t: number) => {
    const by = new Map<string, { n: number; rows: number; ms: number }>();
    for (const l of log) {
      const k = l.sql.replace(/\s+/g, ' ').slice(0, 90);
      const v = by.get(k) ?? { n: 0, rows: 0, ms: 0 };
      v.n++; v.rows += l.rows; v.ms += l.ms; by.set(k, v);
    }
    out.push(`== ${name}: ${(performance.now() - t).toFixed(0)} ms, ${log.length} queries, ${listed} names listed`);
    for (const [k, v] of [...by].sort((a, b) => b[1].rows - a[1].rows).slice(0, 14)) out.push(`  ${v.n}x rows=${v.rows} ${v.ms.toFixed(1)}ms ${k}`);
    log.length = 0; listed = 0;
  };
  let t = performance.now();
  const app = require('@/services/app') as typeof import('@/services/app');
  report('module load (includes transform)', t);
  t = performance.now(); app.gate.reload(); report('gate.reload', t);
  t = performance.now(); app.tidyUp(); report('tidyUp', t);
  t = performance.now(); await app.enterForeground(); report('enterForeground (sync part)', t);
  t = performance.now();
  await new Promise((r) => setTimeout(r, 3000));
  report('after 3 s', t);
  app.leaveForeground();
  t = performance.now(); await app.enterForeground(); await new Promise((r) => setTimeout(r, 3000)); report('second return', t);
  app.leaveForeground();
  process.stdout.write(out.join('\n') + '\n');
}, 120000);
