import { appearsAt, DASH, ringScale, roomFor, SMALLEST } from '../dashes';

const all = Array.from({ length: 96 }, (_, i) => appearsAt(i, 96, 12));

test('each step doubles the dashes, evenly spread', () => {
  for (const count of [12, 24, 48, 96]) {
    const shown = all.flatMap((at, i) => (at <= count ? [i] : []));
    expect(shown).toEqual(Array.from({ length: count }, (_, i) => (i * 96) / count));
  }
});

test('dashes never touch, and gaps never grow much longer than the dashes', () => {
  for (let radius = 32; radius < 400; radius += 7) {
    const count = all.filter((at) => roomFor(at, radius) > 0).length;
    const gap = (2 * Math.PI * radius) / count - DASH.length;
    expect(gap).toBeGreaterThan(5);
    expect(gap).toBeLessThan(24);
  }
});

test('the scale of rings stays the same while the map is only dragged', () => {
  for (const perMetre of [0.2, 1.7, 4.31, 28.9]) {
    expect(ringScale(perMetre * (1 + 1e-9))).toBe(ringScale(perMetre));
    // The outer ring moves by less than a hundredth of a point.
    expect(Math.abs(ringScale(perMetre) - perMetre) * 100).toBeLessThan(0.01);
  }
});

test('rings are hidden at the same zoom as ever', () => {
  expect(ringScale(SMALLEST / 100 - 0.0001)).toBe(0);
  expect(ringScale(SMALLEST / 100 + 0.0001)).toBeGreaterThan(0);
});
