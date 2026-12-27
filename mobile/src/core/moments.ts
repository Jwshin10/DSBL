import { distance, validCoordinate } from './geo';
import { tuning } from './tuning';
import type { Coordinate, FoundAsset } from './types';

export type Moment = {
  /** Stable while its first asset stays pending. */
  key: string;
  assets: FoundAsset[];
  /** Where the moment's first located photo was taken. */
  coordinate: Coordinate | null;
  startsAt: number | null;
  endsAt: number | null;
  /** Assets that need "Where was this?" before they can be saved. */
  missingLocation: string[];
};

export function assetCoordinate(asset: FoundAsset): Coordinate | null {
  return validCoordinate(asset.latitude, asset.longitude);
}

/** Groups pending photos into moments, newest first. Undated photos form one last group. */
export function groupMoments(assets: readonly FoundAsset[]): Moment[] {
  const dated = assets
    .filter((a) => a.capturedAt !== null)
    .sort((a, b) => a.capturedAt! - b.capturedAt! || a.assetID.localeCompare(b.assetID));
  const undated = assets.filter((a) => a.capturedAt === null);

  const groups: { assets: FoundAsset[]; anchor: Coordinate | null }[] = [];
  let current: (typeof groups)[number] | null = null;
  let previousAt = 0;

  for (const asset of dated) {
    const at = asset.capturedAt!;
    const here = assetCoordinate(asset);
    const gap = current !== null && at - previousAt > tuning.momentGap;
    const moved =
      current?.anchor != null &&
      here !== null &&
      distance(current.anchor, here) > tuning.momentDistance;
    if (!current || gap || moved) {
      current = { assets: [], anchor: null };
      groups.push(current);
    }
    current.assets.push(asset);
    current.anchor ??= here;
    previousAt = at;
  }

  const moments = groups.reverse().map((g) => toMoment(g.assets, g.anchor));
  if (undated.length > 0) {
    const anchor = undated.map(assetCoordinate).find((c) => c !== null) ?? null;
    moments.push(toMoment([...undated], anchor));
  }
  return moments;
}

function toMoment(assets: FoundAsset[], coordinate: Coordinate | null): Moment {
  return {
    key: assets[0]!.assetID,
    assets,
    coordinate,
    startsAt: assets[0]!.capturedAt,
    endsAt: assets[assets.length - 1]!.capturedAt,
    missingLocation: assets.filter((a) => !assetCoordinate(a)).map((a) => a.assetID),
  };
}

export type LocationHint = { coordinate: Coordinate; capturedAt: number; differenceMs: number };

/**
 * The located photo taken closest in time, within two hours. Only ever a suggestion: the user
 * must confirm it. `differenceMs` is negative when the other photo was taken earlier.
 */
export function locationHint(
  capturedAt: number | null,
  others: readonly FoundAsset[],
): LocationHint | null {
  if (capturedAt === null) return null;
  let best: LocationHint | null = null;
  for (const other of others) {
    const coordinate = assetCoordinate(other);
    if (!coordinate || other.capturedAt === null) continue;
    const differenceMs = other.capturedAt - capturedAt;
    if (Math.abs(differenceMs) > tuning.momentGap) continue;
    if (!best || Math.abs(differenceMs) < Math.abs(best.differenceMs)) {
      best = { coordinate, capturedAt: other.capturedAt, differenceMs };
    }
  }
  return best;
}
