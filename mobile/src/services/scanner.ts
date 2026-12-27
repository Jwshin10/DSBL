import { validCoordinate } from '@/core/geo';
import { inIgnoredArea, modifiedSince, worthSuggesting } from '@/core/scan';
import type { FoundAsset } from '@/core/types';
import { ignoredAreas } from '@/db/areas';
import { addPending, dropPending, knownAssets, pendingAssets } from '@/db/decisions';
import { getSetting, setSetting } from '@/db/settings';
import type { Db } from '@/db/types';

import type { Clock, LibraryAsset, PhotoLibrary } from './ports';

const PAGE = 200;
const PARALLEL = 6;
/** Pending photos checked for deletion on each scan, newest first. */
const RECHECK = 1000;

export type Scanner = ReturnType<typeof createScanner>;

export function createScanner(deps: {
  db: Db;
  photos: PhotoLibrary;
  clock: Clock;
  /** Called after each batch, so suggestions appear while the scan runs. */
  onFound: () => void;
}) {
  const { db, photos, clock } = deps;
  let running: Promise<void> | null = null;
  let again = false;

  async function scan(): Promise<void> {
    const notBefore = getSetting(db, 'lookBackFrom');
    if (notBefore === null) return;
    if (!(await canRead())) return;

    const startedAt = clock.now();
    const from = scanFrom();
    const last = getSetting(db, 'lastScanAt');
    const everything = last === null || (from === 0 && !getSetting(db, 'scannedAll'));
    // An interrupted first scan never sets `lastScanAt`, so it starts over and skips what it has.
    const filter = everything ? { capturedSince: from } : { modifiedSince: modifiedSince(last) };

    for (let offset = 0; ; offset += PAGE) {
      const page = await photos.page({ ...filter, offset, limit: PAGE });
      const known = knownAssets(db, page.map((a) => a.assetID));
      const fresh = page.filter((a) => !known.has(a.assetID) && worthSuggesting(a, from));
      const found = (await inParallel(fresh, locate)).filter((a) => a !== null);
      // The user may have deleted everything, or changed settings, while this ran.
      if (getSetting(db, 'lookBackFrom') !== notBefore || scanFrom() !== from) return;
      const areas = ignoredAreas(db);
      const wanted = found.filter((a) => !inIgnoredArea(a, areas));
      if (addPending(db, wanted, clock.now()) > 0) deps.onFound();
      if (page.length < PAGE) break;
    }

    // Older ones are checked when they are about to be shown.
    await forgetDeleted(pendingAssets(db, notBefore).slice(0, RECHECK).map((a) => a.assetID));
    if (getSetting(db, 'lookBackFrom') !== notBefore || scanFrom() !== from) return;
    db.transaction(() => {
      setSetting(db, 'lastScanAt', startedAt);
      setSetting(db, 'scannedAll', from === 0);
    });
  }

  /** Old photos are recorded too, unless the user turned them off. They aren't suggested here. */
  function scanFrom(): number {
    return getSetting(db, 'oldPhotosHere') ? 0 : (getSetting(db, 'lookBackFrom') ?? 0);
  }

  async function canRead(): Promise<boolean> {
    const access = await photos.access();
    return access === 'full' || access === 'limited';
  }

  async function locate(asset: LibraryAsset): Promise<FoundAsset | null> {
    try {
      const at = await photos.location(asset.assetID);
      const valid = at && validCoordinate(at.latitude, at.longitude);
      return {
        assetID: asset.assetID,
        kind: asset.mediaType === 'video' ? 'video' : 'photo',
        capturedAt: asset.capturedAt,
        latitude: valid?.latitude ?? null,
        longitude: valid?.longitude ?? null,
        durationMs: asset.durationMs,
        pixelWidth: asset.pixelWidth,
        pixelHeight: asset.pixelHeight,
      };
    } catch {
      // Deleted since the page was read.
      return null;
    }
  }

  async function forgetDeleted(pending: readonly string[]) {
    const gone = await inParallel(pending, async (id) => ((await photos.exists(id)) ? null : id));
    const ids = gone.filter((id) => id !== null);
    if (ids.length > 0) {
      dropPending(db, ids);
      deps.onFound();
    }
  }

  return {
    /** Forgets any of these that were deleted from the library. */
    async check(ids: readonly string[]): Promise<void> {
      if (await canRead()) await forgetDeleted(ids);
    },
    /** Runs one scan at a time. A request during a scan runs another one after it. */
    run(): Promise<void> {
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        try {
          do {
            again = false;
            await scan();
          } while (again);
        } finally {
          running = null;
        }
      })();
      return running;
    },
  };
}

async function inParallel<T, R>(items: readonly T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker));
  return results;
}
