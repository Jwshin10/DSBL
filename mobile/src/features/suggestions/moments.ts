import { distance } from '@/core/geo';
import { groupMoments, type Moment } from '@/core/moments';
import { tuning } from '@/core/tuning';
import type { Coordinate, FoundAsset } from '@/core/types';
import { useData } from '@/features/hooks';
import { dataChanged, ignored, settings, suggestions } from '@/services/app';

/** Moments put off with "Not now". They come back the next time the app starts. */
const later = new Set<string>();

export function putOff(assets: readonly FoundAsset[]) {
  assets.forEach((a) => later.add(a.assetID));
  dataChanged.emit();
}

export const isPutOff = (asset: FoundAsset) => later.has(asset.assetID);

export function useMoments(): Moment[] {
  return useData(() => groupMoments(suggestions.pending().filter((a) => !isPutOff(a))));
}

const REMEMBERED_SKIPS = 100;

/** Skips a whole moment and returns how to undo it. */
export function skipMoment(moment: Moment): () => void {
  const ids = moment.assets.map((a) => a.assetID);
  const before = settings.get('skippedAt');
  if (moment.coordinate) {
    settings.set('skippedAt', [...before, moment.coordinate].slice(-REMEMBERED_SKIPS));
  }
  suggestions.skip(ids);
  return () => {
    settings.set('skippedAt', before);
    suggestions.restore(ids);
  };
}

export function skippedOftenAt(at: Coordinate | null, skippedAt: readonly Coordinate[]): boolean {
  if (!at) return false;
  const near = skippedAt.filter((s) => distance(s, at) <= tuning.ignoredAreaRadius);
  return near.length >= tuning.skipsBeforeIgnoreOffer;
}

export function ignoreAround(at: Coordinate, name: string | null) {
  ignored.add({ ...at, name, radius: tuning.ignoredAreaRadius });
}
