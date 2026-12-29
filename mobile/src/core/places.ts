import { nearestWithin } from './geo';
import { tuning } from './tuning';
import type { Coordinate, LocationSource } from './types';

/** The existing place a new memory should join, or null when it needs a new one. */
export function matchPlace<T extends Coordinate>(places: readonly T[], at: Coordinate): T | null {
  return nearestWithin(places, at, tuning.placeMergeDistance);
}

/**
 * Where things about to be saved will end up, in the order they are saved: at an existing place,
 * or at a new one (`place` is null) where the first of them happened. Those without a spot are left out.
 */
export function groupByPlace<P extends Coordinate, D extends { at: Coordinate | null }>(
  places: readonly P[],
  drafts: readonly D[],
): { place: P | null; at: Coordinate; drafts: D[] }[] {
  const spots = places.map((p) => ({
    latitude: p.latitude, longitude: p.longitude, place: p as P | null, drafts: [] as D[],
  }));
  for (const draft of drafts) {
    if (!draft.at) continue;
    let spot = matchPlace(spots, draft.at);
    if (!spot) {
      spot = { ...draft.at, place: null, drafts: [] };
      spots.push(spot);
    }
    spot.drafts.push(draft);
  }
  return spots
    .filter((s) => s.drafts.length > 0)
    .map(({ latitude, longitude, place, drafts }) => ({ place, at: { latitude, longitude }, drafts }));
}

/**
 * How far off a memory may be (metres), if it was placed with a location too rough to open a
 * place with. Null if that isn't known or it is good enough.
 */
export function roughBy(source: LocationSource, accuracy: number | null): number | null {
  if (source !== 'currentLocation' || accuracy === null) return null;
  return accuracy > tuning.fallbackAccuracy ? accuracy : null;
}
