import { bearing, offset } from '../geo';
import { edgePoint, isInside, mapAngle, spreadOut } from '../hints';

const area = { left: 0, top: 0, right: 400, bottom: 800 };

test.each([
  [0, 200, 0], [90, 400, 400], [180, 200, 800], [270, 0, 400], [45, 400, 200],
])('the edge at %i°', (angle, x, y) => {
  const p = edgePoint(angle, area);
  expect(p.x).toBeCloseTo(x, 3);
  expect(p.y).toBeCloseTo(y, 3);
});

test('inside or not, and never for a point the map cannot place', () => {
  expect(isInside({ x: 10, y: 10 }, area)).toBe(true);
  expect(isInside({ x: -1, y: 10 }, area)).toBe(false);
  expect(isInside({ x: NaN, y: NaN }, area)).toBe(false);
});

test('one glow for places in about the same direction, across north too', () => {
  const angles = [350, 5, 100, -90, 200].map((angle) => ({ angle }));
  expect(spreadOut(angles, 3, 30).map((h) => h.angle)).toEqual([350, 100, -90]);
});

test.each([0, 45, 135, 270])('bearing of %i° matches going that way', (degrees) => {
  const from = { latitude: 51.5, longitude: 179.999 };
  expect(bearing(from, offset(from, 500, degrees))).toBeCloseTo(degrees, 1);
});

test('a glow points the way the map lies, however far away the place is', () => {
  const newYork = { latitude: 40.71, longitude: -74.01 };
  // By compass you set off at 51° for London, but on the map it is further to the east than that.
  expect(mapAngle(newYork, { latitude: 51.51, longitude: -0.13 })).toBeCloseTo(78, 0);
  // Close by, the two agree.
  const near = offset(newYork, 500, 135);
  expect(mapAngle(newYork, near)).toBeCloseTo(bearing(newYork, near), 0);
  // The short way around the world.
  expect(mapAngle({ latitude: 0, longitude: 179.9 }, { latitude: 0, longitude: -179.9 })).toBeCloseTo(90, 5);
});
