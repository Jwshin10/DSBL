import type { Region } from '@/core/geofences';
import type { Coordinate } from '@/core/types';
import { memoryDb } from '@/db/testing';

import type {
  Clock, Geocoder, LibraryAsset, MediaFiles, Notifier, PhotoLibrary, RegionMonitor,
} from './ports';

/** Fakes for tests only. */
export const START = Date.UTC(2025, 5, 15, 12);

export function fakes() {
  let id = 0;
  const clock: Clock & { at: number } = {
    at: START,
    now: () => clock.at,
    timeZone: () => 'Europe/London',
  };
  const files = new Set<string>();
  const media: MediaFiles & {
    files: Set<string>;
    fail: Error | null;
    discarded: string[];
    gate: () => Promise<void>;
    store(): Promise<{ mediaFilename: string; thumbnailFilename: string | null }>;
  } = {
    files,
    fail: null,
    /** Resolves each copy; replace to hold one open. */
    gate: () => Promise.resolve(),
    async store() {
      await media.gate();
      if (media.fail) throw media.fail;
      const mediaFilename = `m${++id}.jpg`;
      const thumbnailFilename = `t${id}.jpg`;
      files.add(mediaFilename).add(thumbnailFilename);
      return { mediaFilename, thumbnailFilename };
    },
    discarded: [],
    discard: ({ uri, temporary }) => void (temporary && media.discarded.push(uri)),
    async adopt(uri) {
      const name = `r${++id}${uri.slice(uri.lastIndexOf('.'))}`;
      files.add(name);
      return name;
    },
    uri: (name: string) => `file:///media/${name}`,
    remove: (names: readonly string[]) => names.forEach((n) => files.delete(n)),
    list: () => [...files],
    totalBytes: () => files.size,
    removeAll: () => files.clear(),
  };

  const geocoder: Geocoder & { online: boolean } = {
    online: true,
    async describe() {
      return geocoder.online ? { name: 'Riverside Park', timeZoneID: 'America/New_York' } : null;
    },
    search: async () => [],
  };

  const library = new Map<string, LibraryAsset & { modifiedAt: number; at: Coordinate | null }>();
  const photos: PhotoLibrary & {
    library: typeof library;
    accessLevel: 'full' | 'limited' | 'denied';
    locationReads: number;
  } = {
    library,
    accessLevel: 'full',
    locationReads: 0,
    access: async () => photos.accessLevel,
    requestAccess: async () => photos.accessLevel,
    shareMore: async () => undefined,
    page: async ({ capturedSince = 0, modifiedSince = 0, offset, limit }) =>
      [...library.values()]
        .filter((a) => (a.capturedAt ?? 0) >= capturedSince && a.modifiedAt >= modifiedSince)
        .slice(offset, offset + limit),
    location: async (assetID) => {
      photos.locationReads++;
      return library.get(assetID)?.at ?? null;
    },
    capturedAt: async (assetID) => library.get(assetID)?.capturedAt ?? null,
    exists: async (assetID) => library.has(assetID),
    file: async (assetID) => `file:///library/${assetID}`,
    heading: async () => null,
    add: async () => 'new-asset',
    onChange: () => () => undefined,
  };

  const monitor: RegionMonitor & { permitted: boolean; regions: Region[] } = {
    supported: true,
    permitted: true,
    regions: [],
    hasPermission: async () => monitor.permitted,
    start: async (regions: Region[]) => void (monitor.regions = regions),
    stop: async () => void (monitor.regions = []),
  };

  const sent: { id: string; name: string | null }[] = [];
  const notifier = {
    arrival: async (place) => void sent.push(place),
    cancelAll: async () => undefined,
  } satisfies Notifier;

  return {
    db: memoryDb(), clock, media, geocoder, photos, monitor, notifier, sent,
    makeID: () => `id-${++id}`,
  };
}
