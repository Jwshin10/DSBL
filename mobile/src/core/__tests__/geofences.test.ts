import { distance, offset } from '../geo';
import { regionTransition, selectGeofences, USER_CIRCLE } from '../geofences';

const user = { latitude: 48.85, longitude: 2.35 };
const make = (count: number, spacing = 1000) =>
  Array.from({ length: count }, (_, i) => ({ id: `p${i}`, ...offset(user, (i + 1) * spacing, 90) }));

describe('choosing geofences', () => {
  test('0 and 20 places are all monitored without a user circle', () => {
    expect(selectGeofences([], user)).toEqual([]);
    const regions = selectGeofences(make(20), user);
    expect(regions).toHaveLength(20);
    expect(regions.some((r) => r.identifier === USER_CIRCLE)).toBe(false);
  });

  test.each([21, 500])('%i places keep the nearest 19 and a user circle', (count) => {
    const shuffled = make(count).reverse();
    const regions = selectGeofences(shuffled, user);
    expect(regions).toHaveLength(20);
    expect(regions.slice(0, 19).map((r) => r.identifier)).toEqual(
      Array.from({ length: 19 }, (_, i) => `p${i}`),
    );
    const circle = regions[19]!;
    expect(circle.identifier).toBe(USER_CIRCLE);
    // The nearest unmonitored place is 20 km away.
    expect(circle.radius).toBeCloseTo(20_000 - 100, 0);
    expect(distance(circle, user)).toBe(0);
  });

  test('the user circle stays between 200 m and 50 km', () => {
    expect(selectGeofences(make(30, 1), user)[19]!.radius).toBe(200);
    expect(selectGeofences(make(30, 20_000), user)[19]!.radius).toBe(50_000);
  });

  test('without a position it still returns at most 20', () => {
    expect(selectGeofences(make(40), null)).toHaveLength(20);
  });
});

describe('region events', () => {
  test('coming back is an arrival', () => {
    expect(regionTransition('outside', 'enter', false)).toEqual({
      presence: 'inside', arrived: true, left: false,
    });
  });
  test('already being inside when monitoring starts is not', () => {
    expect(regionTransition('unknown', 'enter', false).arrived).toBe(false);
    expect(regionTransition('outside', 'enter', true).arrived).toBe(false);
  });
  test('iOS repeating the current state changes nothing', () => {
    expect(regionTransition('inside', 'enter', false).arrived).toBe(false);
    expect(regionTransition('outside', 'exit', false).left).toBe(false);
  });
  test('leaving, or first being seen outside, starts the away clock', () => {
    expect(regionTransition('inside', 'exit', false).left).toBe(true);
    expect(regionTransition('unknown', 'exit', true).left).toBe(true);
  });
});
