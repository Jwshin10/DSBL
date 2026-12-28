import { distance, offset } from '../geo';
import { approximate, areaFor, areaGlows, FINEST_AREA, GLOW_LEAST, glowStrength } from '../glows';
import { iconScale } from '../mapFrame';
import { tuning } from '../tuning';

const park = { latitude: 40.8, longitude: -73.97 };
const place = (id: string, metres: number, memoryCount = 1, bearing = 90) => ({
  id, coordinate: offset(park, metres, bearing), memoryCount,
});

test('an approximate location is near, but the same for the whole area', () => {
  for (const at of [park, { latitude: -33.86, longitude: 151.2 }, { latitude: 69.6, longitude: 18.9 }]) {
    const middle = approximate(at);
    // Walking to the middle always brings the place within sight.
    expect(distance(at, middle)).toBeLessThanOrEqual(tuning.viewRadius);
    expect(distance(at, middle)).toBeLessThanOrEqual((FINEST_AREA / 2) * Math.SQRT2 + 1);
    for (const bearing of [0, 90, 180, 270]) {
      const moved = approximate(offset(middle, FINEST_AREA * 0.45, bearing));
      expect(distance(moved, middle)).toBeLessThan(0.01);
    }
  }
});

test('nothing in a glow gives the exact location away', () => {
  for (const area of [FINEST_AREA, 1200]) {
    const [a] = areaGlows([place('a', 0)], area);
    const middle = approximate(park);
    expect(a!.coordinate).toEqual(middle);
    // Another place in the same area looks exactly the same.
    const [b] = areaGlows([{ id: 'a', coordinate: offset(middle, 30, 200), memoryCount: 1 }], area);
    expect(b!.coordinate.latitude).toBeCloseTo(a!.coordinate.latitude, 9);
    expect(b!.coordinate.longitude).toBeCloseTo(a!.coordinate.longitude, 9);
  }
});

test('places in one area share a glow that counts all their memories', () => {
  const middle = approximate(park);
  const near = [1, 2, 3].map((n) => ({ id: `${n}`, coordinate: offset(middle, 8 * n, 0), memoryCount: n }));
  const glows = areaGlows([...near, place('far', 5000)], FINEST_AREA);
  expect(glows.map((g) => [g.placeIDs, g.memoryCount])).toEqual([[['1', '2', '3'], 6], [['far'], 1]]);
  expect(areaGlows([...near, place('far', 5000)], FINEST_AREA * 1024)).toHaveLength(1);
});

test('areas grow as the map zooms out, and never get finer than the limit', () => {
  expect(areaFor(3)).toBe(FINEST_AREA);
  expect(areaFor(1.6)).toBe(FINEST_AREA);
  for (const zoom of [0.3, 0.05, 0.001]) {
    // Glows shrink with the map, and so does the room each one gets.
    const onScreen = (areaFor(zoom) * zoom) / iconScale(zoom, GLOW_LEAST);
    expect(onScreen).toBeGreaterThanOrEqual(110);
    expect(onScreen).toBeLessThan(220);
  }
  expect(areaFor(0)).toBe(FINEST_AREA);
  expect(areaFor(NaN)).toBe(FINEST_AREA);
});

test('more memories glow brighter, up to a limit', () => {
  const strengths = [1, 2, 5, 12, 20].map(glowStrength);
  for (let i = 1; i < strengths.length; i++) expect(strengths[i]).toBeGreaterThan(strengths[i - 1]!);
  expect(glowStrength(10_000)).toBe(0.9);
});
