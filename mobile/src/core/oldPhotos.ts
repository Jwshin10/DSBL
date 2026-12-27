import { distance } from './geo';
import { tuning } from './tuning';
import type { Coordinate, FoundAsset } from './types';

/** On how many different days, in the phone's time zone, these were taken. */
export function daysTaken(assets: readonly Pick<FoundAsset, 'capturedAt'>[]): number {
  const days = assets
    .filter((a) => a.capturedAt !== null)
    .map((a) => new Date(a.capturedAt!).toDateString());
  return new Set(days).size;
}

/** Home, school or work, most likely: ask once before offering old photos from here. */
export function looksEveryday(
  assets: readonly Pick<FoundAsset, 'capturedAt'>[],
  at: Coordinate,
  keptAnyway: readonly Coordinate[],
): boolean {
  if (keptAnyway.some((k) => distance(k, at) <= tuning.ignoredAreaRadius)) return false;
  return daysTaken(assets) >= tuning.everydayDays;
}

/**
 * A few to start with, spread evenly over the visit. Photos come before videos, which take far
 * more space. The user can change the choice before anything is saved.
 */
export function pickFew<T extends Pick<FoundAsset, 'kind'>>(
  assets: readonly T[],
  count: number = tuning.preselected,
): T[] {
  const photos = assets.filter((a) => a.kind === 'photo');
  if (photos.length === 0) return assets.slice(0, 1);
  if (photos.length <= count) return photos;
  return Array.from({ length: count }, (_, i) => photos[Math.floor(((i + 0.5) * photos.length) / count)]!);
}

/** Where to look for old photos. Stays put while GPS drifts, so the offer doesn't flicker. */
export function settle(previous: Coordinate | null, fix: Coordinate): Coordinate {
  if (previous && distance(previous, fix) <= tuning.hereDrift) return previous;
  return { latitude: fix.latitude, longitude: fix.longitude };
}
