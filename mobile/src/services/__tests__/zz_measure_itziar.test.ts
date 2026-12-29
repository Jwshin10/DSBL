import { pendingAssets } from '@/db/decisions';
import { setSetting } from '@/db/settings';
import { groupMoments } from '@/core/moments';

import { createPending } from '../pending';
import { createScanner } from '../scanner';
import { fakes, START } from '../testing';

test.each([5000, 20000])('measure %i', async (n) => {
  const f = fakes();
  const counts: Record<string, number> = {};
  const count = (k: string) => (counts[k] = (counts[k] ?? 0) + 1);
  for (let i = 0; i < n; i++) {
    const id = `ph://${i}`;
    f.photos.library.set(id, {
      assetID: id, mediaType: 'image', mediaSubtypes: [], capturedAt: START - i * 600_000, modifiedAt: START - 3 * 86_400_000,
      at: { latitude: 40 + (i % 50) * 0.01, longitude: -73 }, durationMs: null, pixelWidth: 4000, pixelHeight: 3000,
    });
  }
  for (const k of ['page', 'location', 'exists', 'access'] as const) {
    const real = f.photos[k] as (...a: any[]) => any;
    (f.photos as any)[k] = (...a: any[]) => (count(k), real(...a));
  }
  for (const k of ['all', 'run', 'get'] as const) {
    const real = (f.db as any)[k];
    if (real) (f.db as any)[k] = (...a: any[]) => (count('db.' + k), real.apply(f.db, a));
  }
  setSetting(f.db, 'lookBackFrom', 0);
  const pending = createPending(f.db);
  let emits = 0, readMs = 0, rows = 0;
  const scanner = createScanner({ ...f, onFound: () => {
    emits++;
    const t = performance.now();
    const list = pending();
    groupMoments(list);
    readMs += performance.now() - t;
    rows += list.length;
  } });
  let t = performance.now();
  await scanner.run();
  console.log(n, 'first scan', JSON.stringify(counts), 'emits', emits, 'rows re-read', rows, 'reread ms', Math.round(readMs), 'total', Math.round(performance.now() - t));
  for (const k of Object.keys(counts)) delete counts[k];
  f.clock.at += 1000;
  t = performance.now();
  await scanner.run();
  console.log(n, 'later scan', JSON.stringify(counts), Math.round(performance.now() - t), 'ms');
  const list = pendingAssets(f.db);
  t = performance.now(); for (let i = 0; i < 5; i++) pendingAssets(f.db); const q = (performance.now() - t) / 5;
  t = performance.now(); for (let i = 0; i < 5; i++) groupMoments(list); const g = (performance.now() - t) / 5;
  console.log(n, 'one pending read ms', q.toFixed(1), 'group ms', g.toFixed(1), 'moments', groupMoments(list).length);
}, 120000);
