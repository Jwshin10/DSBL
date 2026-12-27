import type { Coordinate } from './types';

const EARTH_RADIUS = 6_371_008.8;
const RAD = Math.PI / 180;

/** Great-circle distance in metres. Safe across the 180° meridian and near the poles. */
export function distance(a: Coordinate, b: Coordinate): number {
  const dLat = (b.latitude - a.latitude) * RAD;
  const dLng = (b.longitude - a.longitude) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * RAD) * Math.cos(b.latitude * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The point `metres` away from `from` in the compass direction `bearing` (degrees). */
export function offset(from: Coordinate, metres: number, bearing: number): Coordinate {
  const angle = metres / EARTH_RADIUS;
  const lat1 = from.latitude * RAD;
  const lng1 = from.longitude * RAD;
  const b = bearing * RAD;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angle) + Math.cos(lat1) * Math.sin(angle) * Math.cos(b),
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(b) * Math.sin(angle) * Math.cos(lat1),
      Math.cos(angle) - Math.sin(lat1) * Math.sin(lat2),
    );
  return { latitude: lat2 / RAD, longitude: ((lng2 / RAD + 540) % 360) - 180 };
}

/**
 * A box around everything within `metres`, for a quick database search before measuring. The
 * longitudes are null where a simple range doesn't work: near the poles and the 180° meridian.
 */
export function boxAround(at: Coordinate, metres: number) {
  const lat = (metres / EARTH_RADIUS / RAD) * 1.01;
  const lng = lat / Math.max(Math.cos(at.latitude * RAD), 0.01);
  const simple = Math.abs(at.latitude) < 85 && Math.abs(at.longitude) + lng < 180;
  return {
    south: at.latitude - lat,
    north: at.latitude + lat,
    west: simple ? at.longitude - lng : null,
    east: simple ? at.longitude + lng : null,
  };
}

/** Rejects missing or impossible coordinates, and exactly 0,0 which means "unknown". */
export function validCoordinate(
  latitude: unknown,
  longitude: unknown,
): Coordinate | null {
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

/** Nearest item within `limit` metres, or null. */
export function nearestWithin<T extends Coordinate>(
  items: readonly T[],
  target: Coordinate,
  limit: number,
): T | null {
  let best: T | null = null;
  let bestDistance = limit;
  for (const item of items) {
    const d = distance(item, target);
    if (d <= bestDistance) {
      // Strictly closer wins; on a tie keep the first.
      if (best && d === bestDistance) continue;
      best = item;
      bestDistance = d;
    }
  }
  return best;
}

export function insideAny(
  areas: readonly (Coordinate & { radius: number })[],
  point: Coordinate,
): boolean {
  return areas.some((area) => distance(area, point) <= area.radius);
}
