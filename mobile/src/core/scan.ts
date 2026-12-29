import { insideAny, validCoordinate } from './geo';
import { time, tuning } from './tuning';
import type { FoundAsset, IgnoredArea } from './types';

export type LookBack = 'new' | 'month' | 'year' | 'everything';
export const defaultLookBack: LookBack = 'month';

/** Oldest capture date to suggest. 0 means everything. */
export function lookBackStart(choice: LookBack, now: number): number {
  switch (choice) {
    case 'new':
      return now;
    case 'month':
      return now - 30 * time.DAY;
    case 'year':
      return now - 365 * time.DAY;
    case 'everything':
      return 0;
  }
}

/** Later scans ask for photos modified since the last one, with a day of overlap. */
export function modifiedSince(lastScanAt: number): number {
  return Math.max(0, lastScanAt - tuning.scanOverlap);
}

export type RawAsset = {
  assetID: string;
  mediaType: string;
  mediaSubtypes: readonly string[];
  capturedAt: number | null;
};

/** From before the date the user chose to look back to. One without a date never is. */
export const tooOld = (asset: { capturedAt: number | null }, notBefore: number) =>
  asset.capturedAt !== null && asset.capturedAt < notBefore;

const LEFT_OUT = new Set(['screenshot', 'screenRecording']);

/**
 * Whether a library item could be a memory, before its location is read. Hidden photos, other
 * people's shared albums and extra burst shots never reach here: the library query omits them.
 */
export function worthSuggesting(asset: RawAsset, notBefore: number): boolean {
  if (asset.mediaType !== 'image' && asset.mediaType !== 'video') return false;
  if (asset.mediaSubtypes.some((s) => LEFT_OUT.has(s))) return false;
  return !tooOld(asset, notBefore);
}

export function inIgnoredArea(
  asset: Pick<FoundAsset, 'latitude' | 'longitude'>,
  areas: readonly IgnoredArea[],
): boolean {
  const at = validCoordinate(asset.latitude, asset.longitude);
  return at !== null && insideAny(areas, at);
}

/**
 * Rough size of the copies a batch will make. The library doesn't report file sizes without
 * fetching each file, so this uses typical bitrates.
 */
export function estimateBytes(
  items: readonly Pick<FoundAsset, 'kind' | 'durationMs' | 'pixelWidth' | 'pixelHeight'>[],
): number {
  const MB = 1024 * 1024;
  return items.reduce((sum, item) => {
    if (item.kind === 'photo') return sum + 1.5 * MB;
    const pixels = (item.pixelWidth ?? 1920) * (item.pixelHeight ?? 1080);
    const mbPerSecond = pixels > 1920 * 1080 * 1.5 ? 6 : pixels > 1280 * 720 * 1.5 ? 2.2 : 1;
    return sum + ((item.durationMs ?? 0) / 1000) * mbPerSecond * MB;
  }, 0);
}
