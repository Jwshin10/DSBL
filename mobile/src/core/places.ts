import { nearestWithin } from './geo';
import { tuning } from './tuning';
import type { Coordinate } from './types';

/** The existing place a new memory should join, or null when it needs a new one. */
export function matchPlace<T extends Coordinate>(places: readonly T[], at: Coordinate): T | null {
  return nearestWithin(places, at, tuning.placeMergeDistance);
}
