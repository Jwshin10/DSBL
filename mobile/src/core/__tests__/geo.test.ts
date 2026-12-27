import { distance, offset, validCoordinate } from '../geo';
import { matchPlace } from '../places';

const home = { latitude: 40.7128, longitude: -74.006 };

describe('distance', () => {
  test('matches a known distance', () => {
    const paris = { latitude: 48.8566, longitude: 2.3522 };
    const london = { latitude: 51.5074, longitude: -0.1278 };
    expect(distance(paris, london) / 1000).toBeCloseTo(343.6, 0);
  });
  test('is short across the 180° meridian', () => {
    const d = distance({ latitude: 0, longitude: 179.999 }, { latitude: 0, longitude: -179.999 });
    expect(d).toBeCloseTo(222.4, 0);
  });
  test('is right near the poles', () => {
    const d = distance({ latitude: 89.999, longitude: 0 }, { latitude: 89.999, longitude: 180 });
    expect(d).toBeCloseTo(222.4, 0);
  });
  test('offset is its inverse, also over the meridian', () => {
    for (const from of [home, { latitude: 10, longitude: 179.9999 }, { latitude: -80, longitude: 5 }]) {
      for (const bearing of [0, 90, 180, 270]) {
        expect(distance(from, offset(from, 75, bearing))).toBeCloseTo(75, 3);
      }
    }
  });
});

test('invalid coordinates and 0,0 are ignored', () => {
  expect(validCoordinate(0, 0)).toBeNull();
  expect(validCoordinate(91, 0)).toBeNull();
  expect(validCoordinate(10, 181)).toBeNull();
  expect(validCoordinate(NaN, 1)).toBeNull();
  expect(validCoordinate(undefined, 1)).toBeNull();
  expect(validCoordinate(0, 9.5)).toEqual({ latitude: 0, longitude: 9.5 });
});

describe('matching a memory to a place', () => {
  const places = [{ id: 'home', ...home }];
  test('39 m joins, 41 m does not', () => {
    expect(matchPlace(places, offset(home, 39, 45))?.id).toBe('home');
    expect(matchPlace(places, offset(home, 41, 45))).toBeNull();
  });
  test('the nearest place wins', () => {
    const other = { id: 'other', ...offset(home, 60, 90) };
    expect(matchPlace([...places, other], offset(home, 35, 90))?.id).toBe('other');
    expect(matchPlace([other, ...places], offset(home, 25, 90))?.id).toBe('home');
  });
});
