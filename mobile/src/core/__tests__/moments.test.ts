import { offset } from '../geo';
import { groupMoments, locationHint } from '../moments';
import type { FoundAsset } from '../types';

const T = 1_700_000_000_000;
const MIN = 60_000;
const park = { latitude: 37.77, longitude: -122.42 };
const asset = (
  assetID: string,
  minutes: number | null,
  at: { latitude: number; longitude: number } | null = park,
): FoundAsset => ({
  assetID,
  kind: 'photo',
  capturedAt: minutes === null ? null : T + minutes * MIN,
  latitude: at?.latitude ?? null,
  longitude: at?.longitude ?? null,
  durationMs: null,
  pixelWidth: null,
  pixelHeight: null,
});
const ids = (assets: FoundAsset[]) => groupMoments(assets).map((m) => m.assets.map((a) => a.assetID));

describe('grouping', () => {
  test('an empty library gives no moments', () => expect(groupMoments([])).toEqual([]));

  test('splits after more than two hours, newest first', () => {
    expect(ids([asset('a', 0), asset('b', 120), asset('c', 241)])).toEqual([['c'], ['a', 'b']]);
  });

  test('order of the input does not matter', () => {
    expect(ids([asset('b', 5), asset('a', 0)])).toEqual([['a', 'b']]);
  });

  test('splits when moving more than 150 m from the first located photo', () => {
    const near = offset(park, 149, 0);
    const far = offset(park, 160, 0);
    expect(ids([asset('a', 0), asset('b', 1, near), asset('c', 2, far)])).toEqual([['c'], ['a', 'b']]);
  });

  test('distance is from the first located photo, not the previous one', () => {
    const steps = [0, 100, 200].map((m, i) => asset(`s${i}`, i, offset(park, m, 0)));
    expect(ids(steps)).toEqual([['s2'], ['s0', 's1']]);
  });

  test('photos without a location join by time and are marked', () => {
    const [moment] = groupMoments([asset('a', 0, null), asset('b', 5), asset('c', 6, null)]);
    expect(moment!.assets).toHaveLength(3);
    expect(moment!.missingLocation).toEqual(['a', 'c']);
    expect(moment!.coordinate).toEqual(park);
  });

  test('exactly 0,0 counts as no location', () => {
    const [moment] = groupMoments([asset('a', 0, { latitude: 0, longitude: 0 })]);
    expect(moment!.missingLocation).toEqual(['a']);
  });

  test('undated photos come last, together', () => {
    expect(ids([asset('x', null), asset('a', 0), asset('y', null)])).toEqual([['a'], ['x', 'y']]);
  });
});

describe('"Where was this?" hint', () => {
  test('uses the nearest located photo in time', () => {
    const hint = locationHint(T, [asset('far', 100), asset('near', -20), asset('none', 1, null)]);
    expect(hint?.differenceMs).toBe(-20 * MIN);
  });
  test('ignores anything over two hours away', () => {
    expect(locationHint(T, [asset('a', 121)])).toBeNull();
    expect(locationHint(T, [asset('a', 120)])).not.toBeNull();
    expect(locationHint(null, [asset('a', 0)])).toBeNull();
  });
});
