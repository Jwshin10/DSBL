import { validCoordinate } from '@/core/geo';
import { modifiedSince, worthSuggesting } from '@/core/scan';
import type { FoundAsset } from '@/core/types';
import { addPending, dropPending, knownAssets, pendingAssets } from '@/db/decisions';
import { getSetting, setSetting } from '@/db/settings';
import type { Db } from '@/db/types';

import { inParallel } from './parallel';
import type { Clock, LibraryAsset, PhotoLibrary } from './ports';

const PAGE = 200;
/** How far each page reaches back into the one before, to notice photos moving up the list. */
const OVERLAP = 20;
const STEP = PAGE - OVERLAP;
/** A limit on going back, so that a scan ends whatever the library does. */
const MOST_BACK = 100;
const PARALLEL = 6;
/** Pending photos checked for deletion on each scan, newest first. */
const RECHECK = 1000;
/** A page of the library is worth reading to check for deletion while it lists this many of them. */
const WORTH_A_PAGE = 20;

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

    /** In the library as of this scan, so not worth asking about again. */
    const listed = new Set<string>();
    /** Unless the library changed meanwhile: one of them may be gone by now. */
    let changed = false;
    const unwatch = photos.onChange(() => void (changed = true));
    try {
      let back = 0;
      for (let offset = 0; ;) {
        const page = await photos.page({ ...filter, offset, limit: PAGE });
        // Deleting moves what is further down up the list. With nothing in common with what has been
        // listed, some may have moved past where this page starts, so go back for them.
        if (offset > 0 && back < MOST_BACK && !page.some((a) => listed.has(a.assetID))) {
          back++;
          offset = Math.max(0, offset - STEP);
          continue;
        }
        for (const a of page) listed.add(a.assetID);
        const known = knownAssets(db, page.map((a) => a.assetID));
        const fresh = page.filter((a) => !known.has(a.assetID) && worthSuggesting(a, notBefore));
        const found = (await inParallel(fresh, PARALLEL, locate)).filter((a) => a !== null);
        // The user may have deleted everything while this ran.
        if (getSetting(db, 'lookBackFrom') !== notBefore) return;
        // Ones in an ignored area too: they are only hidden, so removing the area brings them back.
        if (addPending(db, found, clock.now()) > 0) deps.onFound();
        if (page.length < PAGE) break;
        offset += STEP;
      }

      const pending = pendingAssets(db, RECHECK).map((a) => a.assetID);
      let unlisted = pending.filter((id) => !listed.has(id));
      // Only what was modified has been listed, which leaves most to ask about.
      if (sawAll && !changed) unlisted = await notListed(unlisted, notBefore);
      await forgetDeleted(changed ? pending : unlisted);
    } finally {
      unwatch();
    }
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

  /**
   * Those of `wanted` not found by listing the library, newest first. A page is one call and can
   * answer for many, where asking takes a call each. Not being listed doesn't mean deleted.
   */
  async function notListed(wanted: readonly string[], notBefore: number): Promise<string[]> {
    const unseen = new Set(wanted);
    for (let offset = 0; unseen.size >= WORTH_A_PAGE; offset += PAGE) {
      const page = await photos.page({ capturedSince: notBefore, offset, limit: PAGE });
      let found = 0;
      for (const a of page) if (unseen.delete(a.assetID)) found++;
      if (found < WORTH_A_PAGE || page.length < PAGE) break;
    }
    return [...unseen];
  }

  async function forgetDeleted(unlisted: readonly string[]) {
    const gone = await inParallel(unlisted, PARALLEL, async (id) =>
      (await photos.exists(id)) ? null : id,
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
