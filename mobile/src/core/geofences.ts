import { distance } from './geo';
import { tuning } from './tuning';
import type { Coordinate } from './types';

export const USER_CIRCLE = 'user-circle';

export type Region = Coordinate & { identifier: string; radius: number };

/**
 * Which areas to monitor. With more places than iOS allows, the nearest ones are watched and the
 * last slot is a circle around the user: leaving it means it's time to choose again.
 */
export function selectGeofences(
  places: readonly (Coordinate & { id: string })[],
  user: Coordinate | null,
): Region[] {
  const toRegion = (p: Coordinate & { id: string }): Region => ({
    identifier: p.id,
    latitude: p.latitude,
    longitude: p.longitude,
    radius: tuning.arrivalRadius,
  });
  if (places.length <= tuning.maxGeofences) return places.map(toRegion);
  // Without a position there is no "nearest", so watch what we can until one arrives.
  if (!user) return places.slice(0, tuning.maxGeofences).map(toRegion);

  const byDistance = places
    .map((place) => ({ place, d: distance(place, user) }))
    .sort((a, b) => a.d - b.d);
  const slots = tuning.maxGeofences - 1;
  const nearestLeftOut = byDistance[slots]!.d;
  const radius = Math.min(
    tuning.maxUserCircle,
    Math.max(tuning.minUserCircle, nearestLeftOut - tuning.arrivalRadius),
  );
  return [
    ...byDistance.slice(0, slots).map(({ place }) => toRegion(place)),
    { identifier: USER_CIRCLE, latitude: user.latitude, longitude: user.longitude, radius },
  ];
}

export type Presence = 'inside' | 'outside' | 'unknown';
export type RegionEvent = 'enter' | 'exit';
export type Transition = { presence: Presence; arrived: boolean; left: boolean };

/**
 * Turns an iOS region event into what really happened. iOS reports the state of every area again
 * whenever monitoring starts, including each time it relaunches the app in the background, so an
 * event only counts when it differs from the last known state.
 *
 * `justRegistered` marks the reports that follow our own call to start monitoring: being inside
 * then is not an arrival.
 */
export function regionTransition(
  before: Presence,
  event: RegionEvent,
  justRegistered: boolean,
): Transition {
  if (event === 'enter') {
    return {
      presence: 'inside',
      arrived: before === 'outside' && !justRegistered,
      left: false,
    };
  }
  // The first time a place is seen from outside starts the "away" clock.
  return { presence: 'outside', arrived: false, left: before !== 'outside' };
}
