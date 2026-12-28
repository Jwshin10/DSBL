import { tuning } from './tuning';
import type { Coordinate } from './types';

/** Around the equator, as the map draws it (metres). */
const AROUND = 40_075_017;

export type Point = { x: number; y: number };
type Region = Coordinate & { longitudeDelta: number };

/** Where a flat map that isn't turned is: its middle, its zoom, and where on screen that middle is. */
export type MapFrame = Point & {
  /** Points on screen for once around the world. */
  scale: number;
  left: number;
  top: number;
};

/** What stays the same while the map moves. */
export type MapFit = { width: number; left: number; top: number };

/** Position on a flat map of the world, from 0 to 1 both ways. */
export function project(at: Coordinate): Point {
  'worklet';
  const latitude = (Math.max(-85, Math.min(85, at.latitude)) * Math.PI) / 180;
  return {
    x: at.longitude / 360 + 0.5,
    y: 0.5 - Math.log(Math.tan(Math.PI / 4 + latitude / 2)) / (2 * Math.PI),
  };
}

/** Where a projected position is on screen, the short way around the world. */
export function onScreen(frame: MapFrame, at: Point): Point {
  'worklet';
  const across = at.x - frame.x;
  return {
    x: frame.left + (across - Math.round(across)) * frame.scale,
    y: frame.top + (at.y - frame.y) * frame.scale,
  };
}

export function pointsPerMetre(frame: MapFrame, latitude: number): number {
  'worklet';
  return frame.scale / (AROUND * Math.cos((latitude * Math.PI) / 180));
}

/** Down to this share of their size, icons shrink exactly as much as the map does. */
const WITH_MAP = 0.45;

/**
 * How large icons are drawn, up to 1. Close up they have their full size. Zooming out they shrink
 * with the map, as if they were part of it, and further out more slowly, so they can still be
 * found on a map of a whole city. Never below `least`.
 */
export function iconScale(perMetre: number, least: number): number {
  'worklet';
  if (perMetre >= 1) return 1;
  const share = perMetre > WITH_MAP ? perMetre : WITH_MAP * Math.pow(perMetre / WITH_MAP, 0.12);
  return Math.max(least, share);
}

/** How wide the glow of an open pin still is on a map of a whole city, next to the pin itself. */
const GLOW_LEFT = 0.64;

/**
 * How large the glow around an open pin is, for a pin drawn at `scale`. Zooming out, it draws in
 * to a narrow rim, so open pins hardly take more room than locked ones.
 */
export function glowScale(scale: number): number {
  'worklet';
  return GLOW_LEFT + (1 - GLOW_LEFT) * Math.max(0, (scale - 0.3) / 0.7);
}

/** Radius of the inner ring when open pins have their full size (points). Their glow is then just under half as wide as the ring. */
const RING_AT_FULL = 87;
/** Smallest an open pin is drawn while the ring can be seen. About the size of a locked one on a map of a whole city. */
const OPEN_LEAST = 0.3;

/**
 * How large open pins are drawn, up to 1. With its glow, one always takes the same share of the
 * inner ring, so it never hides the ring. Once the ring is too small to be drawn, open pins stay
 * small dots, never larger than locked ones.
 */
export function openScale(perMetre: number, least: number): number {
  'worklet';
  const share = Math.min(1, (perMetre * tuning.unlockRadius) / RING_AT_FULL);
  // The scale whose glow is `share` as wide as at full size: solves scale * glowScale(scale) = share.
  const a = (1 - GLOW_LEFT) / 0.7;
  const b = GLOW_LEFT - 0.3 * a;
  const fitted = (Math.sqrt(b * b + 4 * a * share) - b) / (2 * a);
  return Math.min(iconScale(perMetre, least), Math.max(OPEN_LEAST, fitted));
}

/** From where the map says two coordinates are: `at`, and another `degrees` east of it. */
export function measuredFrame(at: Coordinate, point: Point, degrees: number, east: Point): MapFrame | null {
  const scale = ((east.x - point.x) * 360) / degrees;
  if (!Number.isFinite(scale) || scale <= 0 || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return { ...project(at), scale, left: point.x, top: point.y };
}

export function fitOf(frame: MapFrame, region: Region): MapFit {
  return { width: (frame.scale * region.longitudeDelta) / 360, left: frame.left, top: frame.top };
}

/** Follows the map from the region it reports while it moves. */
export function followed(region: Region, fit: MapFit): MapFrame {
  'worklet';
  const middle = project(region);
  return {
    x: middle.x, y: middle.y, scale: (fit.width * 360) / region.longitudeDelta, left: fit.left, top: fit.top,
  };
}

/** The item drawn closest to a point on screen, if any is within `reach` points of it. */
export function nearestOnScreen<T extends { coordinate: Coordinate }>(
  frame: MapFrame, point: Point, items: readonly T[], reach: number,
): T | null {
  let best: T | null = null;
  let least = reach;
  for (const item of items) {
    const at = onScreen(frame, project(item.coordinate));
    const away = Math.hypot(at.x - point.x, at.y - point.y);
    if (away > least || (best && away === least)) continue;
    best = item;
    least = away;
  }
  return best;
}

const METRES_PER_DEGREE = 111_195;

/** What the map must show for all of these to be in view, with room around them, and at least `least` metres across. */
export function regionAround(
  places: readonly [Coordinate, ...Coordinate[]], least: number,
): Coordinate & { latitudeDelta: number; longitudeDelta: number } {
  const [first] = places;
  const north = places.map((p) => p.latitude);
  // The short way around the world from the first.
  const east = places.map((p) => ((p.longitude - first.longitude + 540) % 360) - 180);
  const [south, top, west, right] = [Math.min(...north), Math.max(...north), Math.min(...east), Math.max(...east)];
  const latitude = (south + top) / 2;
  const across = least / (METRES_PER_DEGREE * Math.cos((latitude * Math.PI) / 180));
  return {
    latitude,
    longitude: ((first.longitude + (west + right) / 2 + 540) % 360) - 180,
    // The width decides, unless the places are further apart north to south.
    latitudeDelta: Math.max(0.0001, (top - south) * 1.5),
    longitudeDelta: Math.min(360, Math.max(across, (right - west) * 1.5)),
  };
}
