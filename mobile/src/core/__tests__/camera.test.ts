import { nextFlash, zoomBy, zoomLimit, zoomPercent, zoomStep } from '../camera';
import { tuning } from '../tuning';

test('a photo cycles through three, a video through two', () => {
  expect([nextFlash('off', 'photo'), nextFlash('auto', 'photo'), nextFlash('on', 'photo')]).toEqual(['auto', 'on', 'off']);
  expect([nextFlash('off', 'video'), nextFlash('on', 'video'), nextFlash('auto', 'video')]).toEqual(['on', 'off', 'off']);
});

test('the same pinch magnifies by the same ratio anywhere, and closing undoes it', () => {
  const once = zoomBy(0, 1.5);
  expect(tuning.cameraZoomRange ** once).toBeCloseTo(1.5);
  expect(zoomBy(once, 1.5)).toBeCloseTo(2 * once);
  expect(zoomBy(once, 1 / 1.5)).toBeCloseTo(0);
});

test('stays within bounds', () => {
  expect(zoomBy(0, 0.5)).toBe(0);
  expect(zoomBy(0, 1000)).toBe(zoomLimit);
  expect(zoomBy(0.2, 0)).toBe(0.2);
});

test('VoiceOver steps reach both ends exactly', () => {
  let zoom = 0;
  for (let i = 0; i < 5; i++) zoom = zoomStep(zoom, 1);
  expect(zoomPercent(zoom)).toBe(100);
  for (let i = 0; i < 5; i++) zoom = zoomStep(zoom, -1);
  expect(zoom).toBe(0);
});
