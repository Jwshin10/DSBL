import { boxAround, distance, offset } from '../geo';
import { daysTaken, looksEveryday, pickFew, settle } from '../oldPhotos';
import { tuning } from '../tuning';

const park = { latitude: 37.52, longitude: 126.93 };
const DAY = 86_400_000;
const taken = (days: number) => Array.from({ length: days }, (_, i) => ({ capturedAt: 1_600_000_000_000 + i * DAY }));

test('counts different days, not photos', () => {
  const [a] = taken(1);
  expect(daysTaken([a!, { capturedAt: a!.capturedAt + 1000 }, { capturedAt: null }])).toBe(1);
  expect(daysTaken(taken(3))).toBe(3);
});

test('asks about places with photos from many days, once', () => {
  expect(looksEveryday(taken(tuning.everydayDays - 1), park, [])).toBe(false);
  expect(looksEveryday(taken(tuning.everydayDays), park, [])).toBe(true);
  expect(looksEveryday(taken(50), park, [offset(park, 100, 90)])).toBe(false);
  expect(looksEveryday(taken(50), park, [offset(park, 500, 90)])).toBe(true);
});

describe('photos chosen to start with', () => {
  const photo = (id: number) => ({ id, kind: 'photo' as const });
  const video = { id: -1, kind: 'video' as const };
  test('are spread over the visit', () => {
    const picked = pickFew(Array.from({ length: 40 }, (_, i) => photo(i)), 4);
    expect(picked.map((p) => p.id)).toEqual([5, 15, 25, 35]);
  });
  test('are all of them when there are few, without videos', () =>
    expect(pickFew([photo(1), video, photo(2)], 4).map((p) => p.id)).toEqual([1, 2]));
  test('are one video when there is nothing else', () =>
    expect(pickFew([video, video], 4)).toHaveLength(1));
});

test('stays put while the location drifts', () => {
  const first = settle(null, park);
  expect(settle(first, offset(park, 30, 45))).toBe(first);
  expect(settle(first, offset(park, 60, 45))).not.toBe(first);
});

test('the search box contains everything within the distance', () => {
  for (const at of [park, { latitude: -60, longitude: 10 }, { latitude: 0.0001, longitude: 0 }]) {
    const box = boxAround(at, 75);
    for (let bearing = 0; bearing < 360; bearing += 15) {
      const p = offset(at, 75, bearing);
      expect(p.latitude >= box.south && p.latitude <= box.north).toBe(true);
      expect(p.longitude >= box.west! && p.longitude <= box.east!).toBe(true);
      expect(distance(p, at)).toBeCloseTo(75, 1);
    }
  }
  expect(boxAround({ latitude: 0, longitude: 179.9999 }, 75).west).toBeNull();
});
