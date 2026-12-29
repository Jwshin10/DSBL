import { allFiles } from '@/db/memories';
import { allPlaces, getPlace, setPlaceName } from '@/db/places';
import type { Db } from '@/db/types';

import type { Geocoder, MediaFiles, Notifier, RegionMonitor } from './ports';

/** Removes files left by a save that was interrupted, for example by the app being closed. */
export function removeStrayFiles(db: Db, media: Pick<MediaFiles, 'list' | 'remove'>): void {
  const known = new Set(allFiles(db));
  const strays = media.list().filter((file) => !known.has(file));
  if (strays.length > 0) media.remove(strays);
}

/** Names places that were saved offline. Returns whether any changed. */
export async function fillPlaceNames(db: Db, geocoder: Geocoder): Promise<boolean> {
  let changed = false;
  for (const place of allPlaces(db).filter((p) => p.name === null)) {
    const area = await geocoder.describe(place);
    // Most likely offline; try again next time instead of asking for every place.
    if (!area) break;
    // It may have been named, or deleted, while this was being looked up.
    if (!area.name || getPlace(db, place.id)?.name !== null) continue;
    setPlaceName(db, place.id, area.name);
    changed = true;
  }
  return changed;
}

/** Removes everything the app has stored. Never touches the photo library. */
export async function deleteEverything(deps: {
  db: Db;
  media: Pick<MediaFiles, 'removeAll'>;
  monitor: RegionMonitor;
  notifier: Notifier;
}): Promise<void> {
  deps.db.transaction(() => {
    for (const table of ['memory', 'place', 'assetDecision', 'ignoredArea', 'setting', 'friendPlace', 'share', 'cardSpot']) {
      deps.db.run(`DELETE FROM ${table}`);
    }
  });
  // Don't leave deleted text behind in the database file. With write-ahead logging the rewritten
  // database only replaces the old one at a checkpoint.
  deps.db.exec('VACUUM');
  deps.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  deps.media.removeAll();
  await Promise.allSettled([deps.monitor.stop(), deps.notifier.cancelAll()]);
}
