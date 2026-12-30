import { plausibleDate } from '@/core/dates';
import { readDoodle } from '@/core/doodle';
import { validCoordinate } from '@/core/geo';
import { matchPlace } from '@/core/places';
import type { Coordinate, LocationSource, MemoryKind } from '@/core/types';
import { decide } from '@/db/decisions';
import { insertMemory } from '@/db/memories';
import { allPlaces, insertPlace } from '@/db/places';
import type { Db } from '@/db/types';

import {
  orCancelled, throwIfCancelled, withTimeout,
  type Clock, type Geocoder, type MakeID, type MediaFiles, type MediaSource, type StoredMedia,
} from './ports';

export type SaveInput = {
  kind: MemoryKind;
  /** UTC milliseconds. */
  capturedAt: number;
  at: Coordinate;
  horizontalAccuracy?: number | null;
  locationSource: LocationSource;
  /** Degrees from true north. */
  heading?: number | null;
  note?: string | null;
  /** What was drawn on it, as the text in `core/doodle.ts`. */
  doodle?: string | null;
  /** Required for photos and videos. */
  media?: MediaSource;
  /** The photo's ID in the library, so it is never suggested again. */
  sourceAssetID?: string | null;
};

export type SaveResult = { memoryID: string; placeID: string; isNewPlace: boolean };

export type SaveDeps = {
  db: Db;
  media: MediaFiles;
  geocoder: Geocoder;
  clock: Clock;
  makeID: MakeID;
};

/** How long a save waits for a place name. It can be filled in later. */
const NAME_TIMEOUT = 3000;

/**
 * Stores a memory and places it. The file is written first, then the record, and a failure or
 * cancellation at any point leaves neither behind.
 */
export async function saveMemory(
  deps: SaveDeps,
  input: SaveInput,
  signal?: AbortSignal,
): Promise<SaveResult> {
  const { db, media, geocoder, clock, makeID } = deps;
  const at = validCoordinate(input.at.latitude, input.at.longitude);
  if (!at) throw new Error('A memory needs a location');
  if (!plausibleDate(input.capturedAt, clock.now())) throw new Error('A memory needs a date');
  if ((input.kind !== 'note') !== Boolean(input.media)) throw new Error('Media does not match kind');
  const note = input.note?.trim() || null;
  if (input.kind === 'note' && !note) throw new Error('A note needs some text');

  throwIfCancelled(signal);
  // Looked up while the media is copied, as either can take a while.
  const naming = withTimeout(geocoder.describe(at), NAME_TIMEOUT, null);
  // A failed copy is reported without waiting for this.
  naming.catch(() => undefined);

  let stored: StoredMedia | null = null;
  if (input.media) {
    const copying = media.store(input.media);
    try {
      stored = await orCancelled(copying, signal);
    } catch (error) {
      // A copy that finishes after cancelling must not stay behind.
      copying.then(discard, () => undefined);
      throw error;
    }
  }

  function discard(files: StoredMedia) {
    media.remove([files.mediaFilename, files.thumbnailFilename].filter((f) => f !== null));
  }

  try {
    const area = await orCancelled(naming, signal);
    throwIfCancelled(signal);
    const now = clock.now();
    const result = db.transaction(() => {
      const memoryID = makeID();
      const existing = matchPlace(allPlaces(db), at);
      const placeID = existing?.id ?? makeID();
      if (!existing) {
        insertPlace(db, { ...at, id: placeID, name: area?.name ?? null, createdAt: now });
      }
      insertMemory(db, {
        id: memoryID,
        kind: input.kind,
        capturedAt: Math.round(input.capturedAt),
        timeZoneID: area?.timeZoneID ?? clock.timeZone(),
        ...at,
        horizontalAccuracy: input.horizontalAccuracy ?? null,
        locationSource: input.locationSource,
        heading: input.heading ?? null,
        note,
        mediaFilename: stored?.mediaFilename ?? null,
        thumbnailFilename: stored?.thumbnailFilename ?? null,
        sourceAssetID: input.sourceAssetID ?? null,
        savedAt: now,
        placeID,
        doodle: input.doodle && readDoodle(input.doodle) ? input.doodle : null,
      });
      if (input.sourceAssetID) {
        decide(db, [input.sourceAssetID], 'saved', now, input.kind === 'video' ? 'video' : 'photo');
      }
      return { memoryID, placeID, isNewPlace: !existing };
    });
    // Not before: after cancelling, the user can still try again with it.
    if (input.media) media.discard(input.media);
    return result;
  } catch (error) {
    if (stored) discard(stored);
    throw error;
  }
}
