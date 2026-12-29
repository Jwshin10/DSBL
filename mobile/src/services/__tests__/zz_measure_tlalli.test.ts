import { distance, offset } from '@/core/geo';
import { stepLock, startTrying } from '@/core/unlock';
import { allPlaces, insertPlace, placeSummaries } from '@/db/places';
import { insertMemory } from '@/db/memories';

import { fakes, START } from '../testing';
import { createUnlockGate } from '../unlockGate';

const park = { latitude: 40.8, longitude: -73.97 };
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]!;
function time(f: () => void, n = 200) {
  const t: number[] = [];
  for (let i = 0; i < n; i++) { const s = process.hrtime.bigint(); f(); t.push(Number(process.hrtime.bigint() - s) / 1e6); }
  return median(t).toFixed(3);
}

for (const count of [100, 1000]) {
  test(`measure ${count}`, () => {
    const f = fakes();
    f.db.transaction(() => {
      for (let i = 0; i < count; i++) {
        const at = offset(park, 20 + ((i * 7919) % 50000), (i * 137.5) % 360);
        insertPlace(f.db, { ...at, id: `p${i}`, name: `n${i}`, createdAt: START });
        for (let j = 0; j < 3; j++) {
          insertMemory(f.db, { id: `m${i}-${j}`, kind: 'note', capturedAt: START, timeZoneID: 'UTC', ...at,
            horizontalAccuracy: null, locationSource: 'userPicked', heading: null, note: 'x', mediaFilename: null,
            thumbnailFilename: null, sourceAssetID: null, savedAt: START, placeID: `p${i}`, doodle: null });
        }
      }
    });
    const calls = { all: 0, first: 0, run: 0 };
    const db = { ...f.db, all: ((...a: [string]) => (calls.all++, f.db.all(...a))) as typeof f.db.all,
      first: ((...a: [string]) => (calls.first++, f.db.first(...a))) as typeof f.db.first,
      run: ((...a: [string]) => (calls.run++, f.db.run(...a))) as typeof f.db.run };
    const gate = createUnlockGate({ ...f, db });
    gate.begin();
    let i = 0;
    const fix = () => { f.clock.at += 1000; gate.onFix({ ...offset(park, (i++ % 50) * 0.5, 90), accuracy: 8, timestamp: f.clock.at }); };
    for (let k = 0; k < 50; k++) fix();
    Object.assign(calls, { all: 0, first: 0, run: 0 });
    let emits = 0;
    gate.subscribe(() => emits++);
    const onFix = time(fix);
    const c = { ...calls };
    const places = allPlaces(f.db);
    const at = { ...park, accuracy: 8, timestamp: f.clock.at };
    const dist = time(() => { for (const p of places) distance(p, at); });
    const step = time(() => { stepLock(startTrying(0), places, at, f.clock.at, true); });
    const sums = placeSummaries(f.db);
    const spread = time(() => { sums.map((p) => ({ ...p, open: false, near: false, distance: 1, friend: null, fetched: null })); });
    const views = sums.map((p) => ({ ...p, distance: distance(p.coordinate, at) }));
    const sort = time(() => { [...views].sort((a, b) => a.distance - b.distance); });
    const sorted = [...views].sort((a, b) => a.distance - b.distance);
    const resort = time(() => { [...sorted].sort((a, b) => a.distance - b.distance); });
    const tick = time(() => gate.tick());
    const corr = time(() => { gate.correctable(); });
    process.stdout.write(`${count}: onFix ${onFix}ms emits ${emits} db ${JSON.stringify(c)} | distance x N ${dist} stepLock ${step} spreadViews ${spread} sort(random) ${sort} sort(sorted) ${resort} tick ${tick} correctable ${corr}\n`);
  });
}
