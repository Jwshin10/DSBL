import { howLongAgo, partsToTime, timeToParts } from '../dates';
import { exifDate } from '../exif';
import { groupMoments } from '../moments';
import { time } from '../tuning';

const L = (y: number, m: number, d: number, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
test('dates', () => {
  const out: string[] = [];
  const say = (k: string, v: unknown) => out.push(`${k} => ${JSON.stringify(v)}`);
  const iso = (v: number | null) => (v === null ? null : new Date(v).toString().slice(0, 24));
  say('TZ', Intl.DateTimeFormat().resolvedOptions().timeZone);
  for (const s of ['2024:02:30 12:00:00', '2023:02:29 12:00:00', '2024:04:31 12:00:00', '2024:05:01 25:00:00', '2024:05:01 12:99:00', '2024:05:01 12:00:75', '0095:05:01 12:00:00'])
    say(s, iso(exifDate({ DateTimeOriginal: s })));
  say('offset 02-30', iso(exifDate({ DateTimeOriginal: '2024:02:30 12:00:00', OffsetTimeOriginal: '+09:00' })));
  for (let d = 358; d <= 366; d++) say(`${d}d`, howLongAgo(1.8e12 - d * time.DAY, 1.8e12));
  say('23:00 -> 01:00 next day', howLongAgo(L(2026, 12, 30, 23), L(2026, 12, 31, 1)));
  say('NYE -> NY', howLongAgo(L(2026, 12, 31, 23, 59), L(2027, 1, 1, 0, 1)));
  say('Mon 23:00 -> Wed 01:00', howLongAgo(L(2026, 12, 28, 23), L(2026, 12, 30, 1)));
  say('US spring day noon->noon-ish 23h', howLongAgo(L(2026, 3, 7, 12), L(2026, 3, 8, 12)));
  say('EU spring', howLongAgo(L(2026, 3, 28, 12), L(2026, 3, 29, 12)));
  say('anniv across DST', howLongAgo(L(2026, 3, 8, 12), L(2027, 3, 8, 12)));
  say('typed 02:30 US gap', iso(partsToTime({ year: 2026, month: 3, day: 8, hour: 2, minute: 30 })));
  say('typed 01:30 EU gap', iso(partsToTime({ year: 2026, month: 3, day: 29, hour: 1, minute: 30 })));
  console.log(out.join('\n'));
});

test('grouping cost', () => {
  const assets = Array.from({ length: 10000 }, (_, i) => ({
    assetID: `ph://${i}`, kind: 'photo' as const, capturedAt: 1.7e12 + i * 20 * 60_000,
    latitude: 1 + (i % 50) * 0.01, longitude: 179.999, durationMs: null, pixelWidth: 1, pixelHeight: 1,
  }));
  const times: number[] = [];
  for (let r = 0; r < 7; r++) { const t = performance.now(); groupMoments(assets); times.push(performance.now() - t); }
  console.log('10k group ms', times.map((t) => t.toFixed(1)).join(' '));
});
