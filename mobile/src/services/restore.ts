import { matchPlace } from '@/core/places';
import { decide } from '@/db/decisions';
import { setSharePeople, setShareSent } from '@/db/friends';
import { insertMemory } from '@/db/memories';
import { allPlaces, getPlace, insertPlace } from '@/db/places';
import type { Db } from '@/db/types';

import type { BackedUpMemory } from './friends';
import { inParallel } from './parallel';
import type { MediaFiles } from './ports';

/** Puts one memory from the backup on this phone. A failure leaves nothing behind. */
export async function restoreMemory(
  deps: {
    db: Db;
    me: string;
    media: Pick<MediaFiles, 'adopt' | 'remove'>;
    download: (path: string) => Promise<string>;
    /** Signed out, turned off or erased while the files were on their way. */
    stopped: () => boolean;
    /** Runs what writes the memory down, for a caller that keeps count. */
    record: (write: () => void) => void;
  },
  memory: BackedUpMemory,
): Promise<void> {
  const { db, me, media } = deps;
  const { details } = memory;
  const files: string[] = [];
  const fetch = async (path: string | null) => {
    if (!path) return null;
    const name = await media.adopt(await deps.download(path));
    files.push(name);
    return name;
  };
  try {
    const [mediaFilename = null, thumbnailFilename = null] =
      await inParallel([memory.media_path, memory.thumbnail_path], 2, fetch);
    if (deps.stopped()) return media.remove(files);
    deps.record(() => db.transaction(() => {
      const at = { latitude: memory.latitude, longitude: memory.longitude };
      // This phone may already have a place there, from before the backup was turned on.
      const place = getPlace(db, memory.place_id) ?? matchPlace(allPlaces(db), at);
      if (!place) {
        insertPlace(db, { ...at, id: memory.place_id, name: memory.place_name, createdAt: details.place_created_at });
      }
      insertMemory(db, {
        id: memory.id,
        kind: memory.kind,
        capturedAt: memory.captured_at,
        timeZoneID: memory.time_zone,
        latitude: details.latitude,
        longitude: details.longitude,
        horizontalAccuracy: details.accuracy,
        locationSource: details.source,
        heading: memory.heading,
        note: memory.note,
        mediaFilename,
        thumbnailFilename,
        sourceAssetID: details.asset,
        savedAt: details.saved_at,
        placeID: place?.id ?? memory.place_id,
        doodle: memory.doodle ?? null,
      });
      if (details.asset) {
        decide(db, [details.asset], 'saved', details.saved_at, memory.kind === 'video' ? 'video' : 'photo');
      }
      setSharePeople(db, me, memory.id, memory.people);
      // The server has the files, so only what is written about them is sent again.
      // Shaped like what `sync` records, so who has it is known until then.
      setShareSent(db, me, memory.id, JSON.stringify([null, memory.people]));
    }));
  } catch (error) {
    media.remove(files);
    throw error;
  }
}
