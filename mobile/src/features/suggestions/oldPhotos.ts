import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { looksEveryday, settle } from '@/core/oldPhotos';
import type { Coordinate, FoundAsset } from '@/core/types';
import { useAppActive, useData, useGate } from '@/features/hooks';
import { dataChanged, dataVersion, photos, settings, suggestions } from '@/services/app';

import { isPutOff } from './moments';

/** Where the user is, once that is accurate enough to open places. */
function useHere(): Coordinate | null {
  const { status, fix } = useGate();
  const [here, setHere] = useState<Coordinate | null>(null);
  const next = !fix ? null : status === 'ready' ? settle(here, fix) : here;
  if (next !== here) setHere(next);
  return next;
}

/** Old photos taken at a spot that haven't been answered or put off. */
export function useOldPhotosAt(at: Coordinate | null): FoundAsset[] {
  const version = useSyncExternalStore(dataChanged.subscribe, dataVersion);
  const latitude = at?.latitude;
  const longitude = at?.longitude;
  return useMemo(
    () =>
      latitude === undefined || longitude === undefined
        ? []
        : suggestions.old({ latitude, longitude }).filter((a) => !isPutOff(a)),
    // Stored data only changes with `version`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, latitude, longitude],
  );
}

export type OldPhotosHere = { at: Coordinate; assets: FoundAsset[]; everyday: boolean };

/** What to offer where the user is standing, or null. */
export function useOldPhotosHere(): OldPhotosHere | null {
  const at = useHere();
  const active = useAppActive();
  const assets = useOldPhotosAt(at);
  const kept = useData(() => settings.get('everydayKept'));
  // Access can be taken away in iPhone Settings, and then none of them could be shown.
  const [readable, setReadable] = useState(false);
  useEffect(() => {
    if (active) void photos.access().then((a) => setReadable(a === 'full' || a === 'limited'));
  }, [active, assets]);
  return useMemo(
    () =>
      at && readable && assets.length > 0
        ? { at, assets, everyday: looksEveryday(assets, at, kept) }
        : null,
    [at, readable, assets, kept],
  );
}

const REMEMBERED = 100;

/** The user wants old photos from here, even though they are here a lot. */
export function keepAnyway(at: Coordinate) {
  settings.set('everydayKept', [...settings.get('everydayKept'), at].slice(-REMEMBERED));
}
