import { iconScale } from './mapFrame';
import type { Coordinate } from './types';

const METRES_PER_DEGREE = 111_195;

/**
 * Smallest area a place that's out of reach is narrowed down to (metres). Glows never say more
 * than this, however far the map is zoomed in. From the middle, every corner is within
 * `viewRadius`, so whoever walks to a glow sees what's there.
 */
export const FINEST_AREA = 70;
/** Close up, glows closer together on screen than this become one (points). */
const APART = 110;
/** Smallest share of its size a glow shrinks to when the map is zoomed out, as pins do. */
export const GLOW_LEAST = 0.28;

export type AreaGlow = {
  key: string;
  coordinate: Coordinate;
  placeIDs: string[];
  memoryCount: number;
};

/** The middle of the square area a coordinate falls in. Everything in the area gives the same answer. */
export function approximate(at: Coordinate, area = FINEST_AREA): Coordinate {
  const high = area / METRES_PER_DEGREE;
  const latitude = Math.max(-89, Math.min(89, (Math.floor(at.latitude / high) + 0.5) * high));
  const wide = high / Math.cos((latitude * Math.PI) / 180);
  const longitude = (Math.floor(at.longitude / wide) + 0.5) * wide;
  return { latitude, longitude: Math.max(-180, Math.min(180, longitude)) };
}

type Sighted = { coordinate: Coordinate; open: boolean; near: boolean };

/** Out of sight, a place may be shown only roughly. */
export const inSight = (place: Sighted) => place.open || place.near;

/** Where the app may say a place is: with far places as glows, only roughly until in sight. */
export const shownAt = (place: Sighted, glowFar: boolean): Coordinate =>
  glowFar && !inSight(place) ? approximate(place.coordinate) : place.coordinate;

/**
 * Size of the areas to use at this zoom, so glows neither crowd together nor say too much. Glows
 * shrink as the map is zoomed out, so they may then be closer together.
 */
export function areaFor(pointsPerMetre: number): number {
  if (!(pointsPerMetre > 0)) return FINEST_AREA;
  const apart = APART * iconScale(pointsPerMetre, GLOW_LEAST);
  const steps = Math.ceil(Math.log2(apart / (FINEST_AREA * pointsPerMetre)));
  return FINEST_AREA * 2 ** Math.max(0, Math.min(15, steps));
}

/** One glow for each area with places in it. Only ever uses the places' approximate locations. */
export function areaGlows(
  places: readonly { id: string; coordinate: Coordinate; memoryCount: number }[],
  area: number,
): AreaGlow[] {
  const glows = new Map<string, AreaGlow>();
  for (const place of places) {
    const at = approximate(place.coordinate);
    const cell = area > FINEST_AREA ? approximate(at, area) : at;
    const key = `${area}:${cell.latitude.toFixed(6)}:${cell.longitude.toFixed(6)}`;
    const glow = glows.get(key);
    if (!glow) {
      glows.set(key, { key, coordinate: at, placeIDs: [place.id], memoryCount: place.memoryCount });
      continue;
    }
    // Leans toward where most of the memories are.
    const share = place.memoryCount / (glow.memoryCount + place.memoryCount || 1);
    glow.coordinate = {
      latitude: glow.coordinate.latitude + (at.latitude - glow.coordinate.latitude) * share,
      longitude: glow.coordinate.longitude + (at.longitude - glow.coordinate.longitude) * share,
    };
    glow.placeIDs.push(place.id);
    glow.memoryCount += place.memoryCount;
  }
  return [...glows.values()];
}

/** Faint for one memory, brighter for more, up to a limit. */
export function glowStrength(memories: number): number {
  return Math.min(1, 0.42 + 0.13 * Math.log2(Math.max(1, memories)));
}
