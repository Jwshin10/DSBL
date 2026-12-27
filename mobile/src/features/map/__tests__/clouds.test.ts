import { cloudImage, CLOUDS, driftOf, edgeImage } from '../clouds';

// What React Native itself reads these styles with.
const { default: parse } = jest.requireActual<{ default: (css: string) => unknown[] }>(
  'react-native/Libraries/StyleSheet/processBackgroundImage',
);

test('React Native can draw every layer', () => {
  for (const shape of [0, 1, 2]) expect(parse(cloudImage(shape, '255,255,255', '0,0,0', 0.5))).toHaveLength(14);
  expect(parse(edgeImage('0,0,0', 0.9))).toHaveLength(4);
});

test('clouds keep moving, smoothly, and never far from their edge', () => {
  CLOUDS.forEach((_, index) => {
    for (let second = 0; second < 600; second++) {
      const now = driftOf(index, second);
      const next = driftOf(index, second + 1 / 30);
      expect(Math.hypot(now.x, now.y)).toBeLessThan(60);
      expect(Math.hypot(next.x - now.x, next.y - now.y)).toBeLessThan(1.5);
      expect(now.opacity).toBeGreaterThan(0.7);
      expect(now.opacity).toBeLessThanOrEqual(1);
    }
  });
});

test('the sky looks different a minute later', () => {
  const sky = (seconds: number) => CLOUDS.map((_, i) => driftOf(i, seconds));
  const moved = sky(60).map((d, i) => Math.hypot(d.x - sky(0)[i]!.x, d.y - sky(0)[i]!.y));
  expect(Math.max(...moved)).toBeGreaterThan(15);
});

test('clouds never push far into the map', () => {
  CLOUDS.forEach((cloud, index) => {
    for (let second = 0; second < 600; second++) {
      const { x, y } = driftOf(index, second);
      if (cloud.x < 0.15) expect(x).toBeLessThan(18);
      if (cloud.x > 0.85) expect(x).toBeGreaterThan(-18);
      if (cloud.y < 0.1) expect(y).toBeLessThan(18);
      if (cloud.y > 0.95) expect(y).toBeGreaterThan(-18);
    }
  });
});
