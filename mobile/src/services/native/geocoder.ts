import * as Location from 'expo-location';

import { validCoordinate } from '@/core/geo';
import type { Coordinate } from '@/core/types';

import type { AreaDescription, Geocoder } from '../ports';

const cache = new Map<string, AreaDescription>();
/** Being looked up right now, so asking again meanwhile gets the same answer. */
const asked = new Map<string, Promise<AreaDescription | null>>();
/** About 10 m: close enough to share a name, and Apple limits how often we may ask. */
const keyFor = (at: Coordinate) => `${at.latitude.toFixed(4)},${at.longitude.toFixed(4)}`;

function nameOf(address: Location.LocationGeocodedAddress): string | null {
  const { name, street, streetNumber, district, city, region, country } = address;
  // `name` is a landmark when there is one, and otherwise often just the house number.
  if (name && !/^\d/.test(name)) return name;
  if (street) return streetNumber ? `${streetNumber} ${street}` : street;
  return district ?? city ?? region ?? country ?? null;
}

async function lookUp(at: Coordinate): Promise<AreaDescription | null> {
  try {
    const [address] = await Location.reverseGeocodeAsync(at);
    // Nothing there, such as at sea. Failing to ask throws instead.
    return address ? { name: nameOf(address), timeZoneID: address.timezone } : { name: null, timeZoneID: null };
  } catch {
    return null;
  }
}

export const appleGeocoder: Geocoder = {
  async describe(at) {
    const key = keyFor(at);
    const known = cache.get(key) ?? asked.get(key);
    if (known) return known;
    const answer = lookUp(at);
    asked.set(key, answer);
    const area = await answer;
    asked.delete(key);
    if (area) cache.set(key, area);
    return area;
  },

  async search(text) {
    const matches = await Location.geocodeAsync(text);
    const results: (Coordinate & { label: string })[] = [];
    for (const match of matches.slice(0, 5)) {
      const at = validCoordinate(match.latitude, match.longitude);
      if (!at) continue;
      const area = await appleGeocoder.describe(at);
      results.push({ ...at, label: area?.name ?? text });
    }
    return results;
  },
};
