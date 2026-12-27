import { offset } from '../geo';
import { startTrying, stepLock, type LockState } from '../unlock';
import type { Coordinate, Fix } from '../types';

const NOW = 1_700_000_000_000;
const place = { id: 'a', latitude: 51.5, longitude: -0.12 };
const at = (metres: number, extra: Partial<Fix> = {}): Fix => ({
  ...offset(place, metres, 90),
  accuracy: 10,
  timestamp: NOW,
  ...extra,
});
const step = (state: LockState, fix: Fix, now = NOW, precise = true) =>
  stepLock(state, [place], fix, now, precise);
const opened = step(startTrying(NOW), at(0)).state;

describe('unlocking', () => {
  test('opens at 74 m but not 76 m', () => {
    expect(step(startTrying(NOW), at(74)).opened).toEqual(['a']);
    expect(step(startTrying(NOW), at(76)).opened).toEqual([]);
  });

  test('poor accuracy does not unlock, however long it tries', () => {
    expect(step(startTrying(NOW - 60_000), at(0, { accuracy: 101 })).opened).toEqual([]);
  });

  test('100 m accuracy is accepted only after 15 seconds of trying', () => {
    expect(step(startTrying(NOW - 14_000), at(0, { accuracy: 100 })).opened).toEqual([]);
    expect(step(startTrying(NOW - 15_000), at(0, { accuracy: 100 })).opened).toEqual(['a']);
  });

  test('a good fix restarts the wait for the fallback', () => {
    const good = step(startTrying(NOW - 60_000), at(500)).state;
    expect(good.tryingSince).toBeNull();
    expect(step(good, at(0, { accuracy: 80 })).opened).toEqual([]);
  });

  test('an old fix does not unlock', () => {
    expect(step(startTrying(NOW), at(0, { timestamp: NOW - 15_000 })).opened).toEqual([]);
    expect(step(startTrying(NOW), at(0, { timestamp: NOW - 14_999 })).opened).toEqual(['a']);
  });

  test('approximate location never unlocks', () => {
    expect(step(startTrying(NOW - 60_000), at(0), NOW, false).opened).toEqual([]);
  });

  test('several places in range all open, nearest first', () => {
    const near = { id: 'near', ...offset(place, 60, 90) };
    const result = stepLock(startTrying(NOW), [place, near], at(50), NOW, true);
    expect(result.state.openIDs).toEqual(['near', 'a']);
  });
});

describe('locking again', () => {
  test('no flicker between 75 m and 110 m', () => {
    let state = opened;
    for (const metres of [80, 109, 76, 100, 109]) {
      const r = step(state, at(metres));
      expect(r.closed).toEqual([]);
      state = r.state;
    }
    expect(state.openIDs).toEqual(['a']);
  });

  test('one stray fix does not lock, two in a row do', () => {
    const stray = step(opened, at(300));
    expect(stray.closed).toEqual([]);
    const back = step(stray.state, at(20));
    const again = step(back.state, at(300));
    expect(again.closed).toEqual([]);
    expect(step(again.state, at(300)).closed).toEqual(['a']);
  });

  test('checking the same fix twice does not count twice', () => {
    const stray = step(opened, at(300)).state;
    expect(stepLock(stray, [place], at(300), NOW, true, false).closed).toEqual([]);
  });

  test('a deleted place closes', () => {
    expect(stepLock(opened, [], at(0), NOW, true).closed).toEqual(['a']);
  });
});

test('works across the 180° meridian', () => {
  const fiji: Coordinate & { id: string } = { id: 'f', latitude: -17, longitude: 179.9999 };
  const fix: Fix = { latitude: -17, longitude: -179.9999, accuracy: 5, timestamp: NOW };
  expect(stepLock(startTrying(NOW), [fiji], fix, NOW, true).opened).toEqual(['f']);
});
