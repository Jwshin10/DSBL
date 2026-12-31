import { distance } from '@/core/geo';
import { groupMoments, type Moment } from '@/core/moments';
import { tuning } from '@/core/tuning';
import type { Coordinate, FoundAsset } from '@/core/types';
import { useData } from '@/features/hooks';
import { dataChanged, ignored, settings, suggestions } from '@/services/app';

/** Moments put off with "Not now". They come back the next time the app starts. */
const later = new Set<string>();
/** Goes up whenever `later` changes. */
let laterVersion = 0;

/** Puts off a whole moment and returns how to undo it. */
export function putOff(moment: Moment): () => void {
  const ids = moment.assets.map((a) => a.assetID);
  const change = (apply: (id: string) => void) => {
    ids.forEach(apply);
    laterVersion++;
    dataChanged.emit();
  };
  change((id) => later.add(id));
  return () => change((id) => later.delete(id));
}

let grouped: { from: readonly FoundAsset[]; version: number; moments: Moment[] } | null = null;

/** The map and the list both show these, and there can be thousands of photos in them. */
function currentMoments(): Moment[] {
  const from = suggestions.pending();
  if (grouped?.from !== from || grouped.version !== laterVersion) {
    grouped = { from, version: laterVersion, moments: groupMoments(from.filter((a) => !later.has(a.assetID))) };
  }
  return grouped.moments;
}

export const useMoments = (): Moment[] => useData(currentMoments);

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
