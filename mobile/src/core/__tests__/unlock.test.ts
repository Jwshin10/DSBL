import { offset } from '../geo';
import { tuning } from '../tuning';
import { brightness, startTrying, stepLock, type LockState } from '../unlock';
import type { Coordinate, Fix } from '../types';

const NOW = 1_700_000_000_000;
const place = { id: 'a', latitude: 51.5, longitude: -0.12 };
const at = (metres: number, extra: Partial<Fix> = {}): Fix => ({
  ...offset(place, metres, 90),
  accuracy: 8,
  timestamp: NOW,
  ...extra,
});
const step = (state: LockState, fix: Fix, now = NOW, precise = true) =>
  stepLock(state, [place], fix, now, precise);
const opened = step(startTrying(NOW), at(0)).state;
/** What a step locked. */
const closed = (before: LockState, { state }: { state: LockState }) =>
  before.openIDs.filter((id) => !state.openIDs.includes(id));

describe('unlocking', () => {
  test('opens at 9 m but not 11 m', () => {
    expect(step(startTrying(NOW), at(9)).opened).toEqual(['a']);
    expect(step(startTrying(NOW), at(11)).opened).toEqual([]);
  });

  test('poor accuracy does not unlock, however long it tries', () => {
    expect(step(startTrying(NOW - 60_000), at(0, { accuracy: 26 })).opened).toEqual([]);
  });

  test('25 m accuracy is accepted only after 15 seconds of trying', () => {
    expect(step(startTrying(NOW - 14_000), at(0, { accuracy: 25 })).opened).toEqual([]);
    expect(step(startTrying(NOW - 15_000), at(0, { accuracy: 25 })).opened).toEqual(['a']);
  });

  test('a good fix restarts the wait for the fallback', () => {
    const good = step(startTrying(NOW - 60_000), at(500)).state;
    expect(good.tryingSince).toBeNull();
    expect(step(good, at(0, { accuracy: 20 })).opened).toEqual([]);
  });

  test('an old fix does not unlock', () => {
    expect(step(startTrying(NOW), at(0, { timestamp: NOW - 15_000 })).opened).toEqual([]);
    expect(step(startTrying(NOW), at(0, { timestamp: NOW - 14_999 })).opened).toEqual(['a']);
  });

  test('approximate location never unlocks', () => {
    expect(step(startTrying(NOW - 60_000), at(0), NOW, false).opened).toEqual([]);
  });

  test('several places in range all open, nearest first', () => {
    const near = { id: 'near', ...offset(place, 6, 90) };
    const result = stepLock(startTrying(NOW), [place, near], at(5), NOW, true);
    expect(result.state.openIDs).toEqual(['near', 'a']);
  });
});

describe('locking again', () => {
  test('no flicker between 10 m and 15 m', () => {
    let state = opened;
    for (const metres of [11, 14, 10.5, 14.9, 13]) {
      const r = step(state, at(metres));
      expect(closed(state, r)).toEqual([]);
      state = r.state;
    }
    expect(state.openIDs).toEqual(['a']);
  });

  test('two stray fixes do not lock, three in a row do', () => {
    const twice = (state: LockState) => {
      const first = step(state, at(16));
      const second = step(first.state, at(16));
      expect([...closed(state, first), ...closed(first.state, second)]).toEqual([]);
      return second.state;
    };
    const again = twice(step(twice(opened), at(10)).state);
    expect(closed(again, step(again, at(16)))).toEqual(['a']);
  });

  test('checking the same fix twice does not count twice', () => {
    const stray = step(step(opened, at(300)).state, at(300)).state;
    expect(stray.openIDs).toEqual(['a']);
    expect(closed(stray, stepLock(stray, [place], at(300), NOW, true, false))).toEqual([]);
  });

  test('a deleted place closes', () => {
    expect(closed(opened, stepLock(opened, [], at(0), NOW, true))).toEqual(['a']);
  });
});

test('works across the 180° meridian', () => {
  const fiji: Coordinate & { id: string } = { id: 'f', latitude: -17, longitude: 179.99998 };
  const fix: Fix = { latitude: -17, longitude: -179.99998, accuracy: 5, timestamp: NOW };
  expect(stepLock(startTrying(NOW), [fiji], fix, NOW, true).opened).toEqual(['f']);
});

test('dimmer with distance, but never gone while in sight', () => {
  const lights = [0, 10, 11, 20, 60, 100].map(brightness);
  expect(lights.slice(0, 2)).toEqual([1, 1]);
  for (let i = 2; i < lights.length; i++) expect(lights[i]).toBeLessThan(lights[i - 1]!);
  expect(brightness(100)).toBeCloseTo(0.2, 6);
});

test('a memory opens where it was made, even if it joined a place nearby', () => {
  expect(tuning.placeMergeDistance).toBeLessThanOrEqual(tuning.unlockRadius);
});
