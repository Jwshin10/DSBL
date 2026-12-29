import * as Location from 'expo-location';

import { appleGeocoder } from '../native/geocoder';

jest.mock('expo-location', () => ({ reverseGeocodeAsync: jest.fn() }));
const lookUp = jest.mocked(Location.reverseGeocodeAsync);
const pier = { latitude: 51.5, longitude: -0.1 };

test('asks once for the same spot, and again after a failure', async () => {
  lookUp.mockRejectedValueOnce(new Error('offline'));
  expect(await Promise.all([appleGeocoder.describe(pier), appleGeocoder.describe(pier)])).toEqual([null, null]);
  expect(lookUp).toHaveBeenCalledTimes(1);
  lookUp.mockResolvedValue([{ name: 'Pier', timezone: 'Europe/London' } as Location.LocationGeocodedAddress]);
  const area = { name: 'Pier', timeZoneID: 'Europe/London' };
  expect(await Promise.all([appleGeocoder.describe(pier), appleGeocoder.describe(pier)])).toEqual([area, area]);
  expect(await appleGeocoder.describe(pier)).toEqual(area);
  expect(lookUp).toHaveBeenCalledTimes(2);
});

test('somewhere without an address is an answer, unlike being offline', async () => {
  const sea = { latitude: 0.5, longitude: -30 };
  lookUp.mockRejectedValueOnce(new Error('offline'));
  expect(await appleGeocoder.describe(sea)).toBeNull();
  lookUp.mockResolvedValueOnce([]);
  expect(await appleGeocoder.describe(sea)).toEqual({ name: null, timeZoneID: null });
});
