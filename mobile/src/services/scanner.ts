import { validCoordinate } from '@/core/geo';
import { modifiedSince, worthSuggesting } from '@/core/scan';
import type { FoundAsset } from '@/core/types';
import { addPending, dropPending, knownAssets, pendingAssets } from '@/db/decisions';
import { getSetting, setSetting } from '@/db/settings';
import type { Db } from '@/db/types';

import { inParallel } from './parallel';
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
    const access = await photos.access();
    if (access !== 'full' && access !== 'limited') return;

    const startedAt = clock.now();
    const last = getSetting(db, 'lastScanAt');
    // Allowing Linger to see a photo doesn't change the photo, so what was modified isn't enough
    // while only some can be seen, or the first time all can. An interrupted first scan never sets
    // `lastScanAt`, so it starts over. What is known already is skipped.
    const sawAll = last !== null && access === 'full' && getSetting(db, 'scannedWith') === 'full';
    const filter = sawAll ? { modifiedSince: modifiedSince(last) } : { capturedSince: notBefore };

    for (let offset = 0; ; offset += PAGE) {
      const page = await photos.page({ ...filter, offset, limit: PAGE });
      const known = knownAssets(db, page.map((a) => a.assetID));
      const fresh = page.filter((a) => !known.has(a.assetID) && worthSuggesting(a, notBefore));
      const found = (await inParallel(fresh, PARALLEL, locate)).filter((a) => a !== null);
      // The user may have deleted everything while this ran.
      if (getSetting(db, 'lookBackFrom') !== notBefore) return;
      // Ones in an ignored area too: they are only hidden, so removing the area brings them back.
      if (addPending(db, found, clock.now()) > 0) deps.onFound();
      if (page.length < PAGE) break;
    }

    await forgetDeleted();
    if (getSetting(db, 'lookBackFrom') !== notBefore) return;
    setSetting(db, 'lastScanAt', startedAt);
    setSetting(db, 'scannedWith', access);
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

  async function forgetDeleted() {
    const pending = pendingAssets(db, RECHECK);
    const gone = await inParallel(pending, PARALLEL, async (a) =>
      (await photos.exists(a.assetID)) ? null : a.assetID,
    );
    const ids = gone.filter((id) => id !== null);
    if (ids.length > 0) {
      dropPending(db, ids);
      deps.onFound();
    }
  }

  return {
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
