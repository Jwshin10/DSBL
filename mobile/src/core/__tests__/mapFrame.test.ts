import { distance, offset } from '../geo';
import {
  fitOf, followed, glowScale, iconScale, measuredFrame, nearestOnScreen, onScreen, openScale, pointsPerMetre, project, regionAround, type MapFrame,
} from '../mapFrame';
import { tuning } from '../tuning';

const home = { latitude: 40.8, longitude: -73.97 };
const frame: MapFrame = { ...project(home), scale: 6e7, left: 200, top: 380 };
const at = (metres: number, bearing: number, f = frame) => onScreen(f, project(offset(home, metres, bearing)));

test('the middle is where the map says it is, and north is up', () => {
  expect(at(0, 0).x).toBeCloseTo(200, 6);
  expect(at(0, 0).y).toBeCloseTo(380, 6);
  expect(at(50, 0).y).toBeLessThan(380);
  expect(at(50, 90).x).toBeGreaterThan(200);
});

test('distances on screen match the scale in every direction', () => {
  const scale = pointsPerMetre(frame, home.latitude);
  for (const bearing of [0, 60, 90, 200]) {
    const p = at(50, bearing);
    // Within half a percent: the map treats the Earth as slightly larger than geo.ts does.
    expect(Math.abs(Math.hypot(p.x - 200, p.y - 380) / (50 * scale) - 1)).toBeLessThan(0.005);
  }
});

test('is recovered from where two coordinates are', () => {
  const east = onScreen(frame, project({ ...home, longitude: home.longitude + 0.001 }));
  const measured = measuredFrame(home, { x: 200, y: 380 }, 0.001, east)!;
  expect(measured.scale / frame.scale).toBeCloseTo(1, 6);
  expect(measuredFrame(home, { x: 200, y: 380 }, 0.001, { x: 200, y: 380 })).toBeNull();
  expect(measuredFrame(home, { x: NaN, y: 380 }, 0.001, east)).toBeNull();
});

test('follows the map while it is dragged and zoomed', () => {
  const region = { ...home, longitudeDelta: 0.002 };
  const fit = fitOf(frame, region);
  expect(followed(region, fit).scale).toBeCloseTo(frame.scale, 3);
  // Zoomed in twice as far around a new middle.
  const there = offset(home, 100, 90);
  const closer = followed({ ...there, longitudeDelta: 0.001 }, fit);
  expect(closer.scale).toBeCloseTo(frame.scale * 2, 3);
  expect(onScreen(closer, project(there))).toEqual({ x: 200, y: 380 });
});

test('takes the short way around the world', () => {
  const edge: MapFrame = { ...project({ latitude: 0, longitude: 179.99 }), scale: 1e6, left: 200, top: 380 };
  const p = onScreen(edge, project({ latitude: 0, longitude: -179.99 }));
  expect(p.x).toBeCloseTo(200 + (0.02 / 360) * 1e6, 3);
});

test('a tap finds the closest item within reach', () => {
  const items = [20, 50, 60].map((metres) => ({ metres, coordinate: offset(home, metres, 90) }));
  const tap = at(56, 90);
  expect(nearestOnScreen(frame, tap, items, 30)?.metres).toBe(60);
  expect(nearestOnScreen(frame, { x: tap.x, y: tap.y + 200 }, items, 30)).toBeNull();
});

test('icons only ever get smaller while zooming out', () => {
  let before = 1;
  for (let perMetre = 4; perMetre > 0.0001; perMetre *= 0.9) {
    const now = iconScale(perMetre, 0.28);
    expect(now).toBeLessThanOrEqual(before);
    // No sudden jumps either.
    expect(before - now).toBeLessThan(0.11);
    before = now;
  }
  expect(before).toBe(0.28);
});

test('the glow around open pins draws in while zooming out', () => {
  expect(glowScale(1)).toBe(1);
  let before = 1;
  for (let scale = 1; scale >= 0.28; scale -= 0.02) {
    expect(glowScale(scale)).toBeLessThanOrEqual(before);
    before = glowScale(scale);
  }
  // Still a rim around the largest pin (48 of 84 points), but not much more.
  expect(before * 84).toBeGreaterThan(50);
  expect(before * 84).toBeLessThan(56);
});

test('an open pin with its glow keeps the same share of the inner ring while the ring shows', () => {
  const share = (perMetre: number) => {
    const scale = openScale(perMetre, 0.28);
    return (84 * scale * glowScale(scale)) / (2 * tuning.unlockRadius * perMetre);
  };
  for (const perMetre of [8.7, 6, 4, 2.5, 1.7]) expect(share(perMetre)).toBeCloseTo(0.483, 2);
  // The ring is hidden below a radius of 15 points.
  expect(share(1.5)).toBeLessThan(0.55);
  // Closer up it takes less.
  expect(share(12)).toBeLessThan(0.48);
});

test('open pins never grow when zooming out, and never outgrow locked ones', () => {
  let before = 1;
  for (let perMetre = 20; perMetre > 0.0005; perMetre /= 1.2) {
    const now = openScale(perMetre, 0.28);
    expect(now).toBeLessThanOrEqual(before + 1e-9);
    expect(now).toBeLessThanOrEqual(iconScale(perMetre, 0.28));
    expect(now).toBeGreaterThanOrEqual(0.28);
    before = now;
  }
});

test('moving in on one place puts it in the middle, at walking distance', () => {
  const region = regionAround([home], 230);
  expect(region.latitude).toBeCloseTo(home.latitude, 9);
  expect(region.longitude).toBeCloseTo(home.longitude, 9);
  const edge = { latitude: home.latitude, longitude: home.longitude + region.longitudeDelta };
  expect(distance(home, edge)).toBeCloseTo(230, 0);
});

test('moving in on several places keeps all of them in view', () => {
  const spread: [typeof home, ...(typeof home)[]] = [home, offset(home, 3000, 90), offset(home, 5000, 180)];
  const region = regionAround(spread, 230);
  for (const p of spread) {
    expect(Math.abs(p.latitude - region.latitude)).toBeLessThan(region.latitudeDelta / 2);
    expect(Math.abs(p.longitude - region.longitude)).toBeLessThan(region.longitudeDelta / 2);
  }
  // Also on both sides of the date line.
  const line = regionAround([{ latitude: 0, longitude: 179.99 }, { latitude: 0, longitude: -179.99 }], 230);
  expect(Math.abs(line.longitude)).toBeCloseTo(180, 6);
  expect(line.longitudeDelta).toBeLessThan(0.1);
});
