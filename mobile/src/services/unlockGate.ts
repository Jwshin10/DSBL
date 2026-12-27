import { distance } from '@/core/geo';
import { matchPlace } from '@/core/places';
import { tuning } from '@/core/tuning';
import type { Coordinate, Fix, LockedPlace, MemoryKind } from '@/core/types';
import { fixCanUnlock, startTrying, stepLock, type LockState } from '@/core/unlock';
import * as memories from '@/db/memories';
import * as places from '@/db/places';
import type { Db } from '@/db/types';

import type { Clock, MakeID, MediaFiles } from './ports';
import { createSignal } from './signal';

/** Content of an open place. Screens only ever get this from the gate. */
export type OpenMemory = {
  id: string;
  placeID: string;
  kind: MemoryKind;
  capturedAt: number;
  timeZoneID: string;
  heading: number | null;
  note: string | null;
  mediaUri: string | null;
  thumbnailUri: string | null;
};

export type PlaceView = LockedPlace & {
  open: boolean;
  /** Metres, or null while the location is unknown. */
  distance: number | null;
};

export type GateStatus =
  /** Waiting for a usable fix. */
  | 'searching'
  /** Fixes arrive but aren't accurate enough. */
  | 'inaccurate'
  /** Precise Location is off. */
  | 'approximate'
  | 'ready';

export type GateSnapshot = { status: GateStatus; fix: Fix | null; places: PlaceView[] };

/**
 * Memories saved together whose location can still be corrected from anywhere. Never says what
 * they are.
 */
export type Correctable = {
  ids: string[];
  placeID: string;
  savedAt: number;
  placeName: string | null;
  coordinate: Coordinate;
};

/** Memories saved this soon after each other were saved together. */
const SAME_BATCH = 60_000;

export class LockedError extends Error {
  constructor() {
    super('This place is locked');
    this.name = 'LockedError';
  }
}

export type UnlockGate = ReturnType<typeof createUnlockGate>;

/**
 * Decides which places are open, and is the only thing that hands memory content to screens.
 * See SPEC.md section 6.
 */
export function createUnlockGate(deps: {
  db: Db;
  clock: Clock;
  media: Pick<MediaFiles, 'uri' | 'remove'>;
  makeID: MakeID;
}) {
  const { db, clock, media } = deps;
  const changed = createSignal();
  const returned = createSignal<string[]>();
  /** Places seen from outside since launch, so opening them counts as a return. */
  const seenFromOutside = new Set<string>();
  let lock: LockState = startTrying(clock.now());
  let fix: Fix | null = null;
  let precise = true;
  let running = false;
  let snapshot: GateSnapshot = build();

  function status(): GateStatus {
    if (!precise) return 'approximate';
    const now = clock.now();
    if (!fix || now - fix.timestamp >= tuning.maxFixAge) return 'searching';
    if (fixCanUnlock(fix, now, precise, lock.tryingSince)) return 'ready';
    const triedFor = lock.tryingSince === null ? 0 : now - lock.tryingSince;
    return triedFor >= tuning.fallbackAfter ? 'inaccurate' : 'searching';
  }

  function build(): GateSnapshot {
    const open = new Set(lock.openIDs);
    const views = places.placeSummaries(db).map((p): PlaceView => ({
      ...p,
      open: open.has(p.id),
      distance: fix && precise ? distance(p.coordinate, fix) : null,
    }));
    views.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    return { status: status(), fix, places: views };
  }

  function publish() {
    snapshot = build();
    changed.emit();
  }

  function evaluate(isNewFix: boolean) {
    if (!running || !fix) return publish();
    const now = clock.now();
    const all = places.allPlaces(db);
    const step = stepLock(lock, all, fix, now, precise, isNewFix);
    lock = step.state;

    const comebacks: string[] = [];
    for (const place of all) {
      if (step.opened.includes(place.id)) {
        places.setPlaceTime(db, place.id, 'lastOpenedAt', now);
        const isReturn =
          seenFromOutside.has(place.id) || now - place.createdAt > tuning.minimumAway;
        if (isReturn) {
          if (place.firstReturnAt === null) {
            places.setPlaceTime(db, place.id, 'firstReturnAt', now);
          }
          comebacks.push(place.id);
        }
      }
      if (
        !lock.openIDs.includes(place.id) &&
        fix.accuracy <= tuning.fallbackAccuracy &&
        distance(place, fix) > tuning.relockDistance
      ) {
        seenFromOutside.add(place.id);
      }
    }
    publish();
    if (comebacks.length > 0) returned.emit(comebacks);
  }

  const isOpen = (placeID: string) => running && lock.openIDs.includes(placeID);

  function requireOpenMemory(id: string) {
    const row = memories.getMemory(db, id);
    if (!row || !isOpen(row.placeID)) throw new LockedError();
    return row;
  }

  return {
    subscribe: changed.subscribe,
    /** Fires when the user comes back to a place and it opens. */
    onReturn: returned.subscribe,
    getSnapshot: () => snapshot,
    isOpen,

    /** The app came to the foreground: start trying to unlock. */
    begin() {
      running = true;
      fix = null;
      lock = startTrying(clock.now());
      publish();
    },
    /** The app left the foreground: everything locks. */
    end() {
      running = false;
      fix = null;
      lock = startTrying(clock.now());
      publish();
    },
    onFix(next: Fix) {
      if (!running) return;
      const isNew = !fix || next.timestamp > fix.timestamp;
      if (fix && next.timestamp < fix.timestamp) return;
      fix = next;
      evaluate(isNew);
    },
    setPrecise(value: boolean) {
      if (precise === value) return;
      precise = value;
      evaluate(false);
    },
    /** Something was saved, moved or deleted. */
    reload: () => evaluate(false),
    /** Time passed without a new fix. */
    tick() {
      if (status() !== snapshot.status) publish();
    },

    memories(placeID: string): OpenMemory[] {
      if (!isOpen(placeID)) throw new LockedError();
      return memories.memoriesAt(db, placeID).map((row) => ({
        id: row.id,
        placeID: row.placeID,
        kind: row.kind,
        capturedAt: row.capturedAt,
        timeZoneID: row.timeZoneID,
        heading: row.heading,
        note: row.note,
        mediaUri: row.mediaFilename && media.uri(row.mediaFilename),
        thumbnailUri: row.thumbnailFilename && media.uri(row.thumbnailFilename),
      }));
    },

    setNote(id: string, note: string) {
      requireOpenMemory(id);
      memories.setNote(db, id, note.trim() || null);
      publish();
    },

    deleteMemory(id: string) {
      const row = requireOpenMemory(id);
      db.transaction(() => {
        memories.deleteMemory(db, id);
        places.deleteEmptyPlaces(db);
      });
      media.remove(memories.filesOf(row));
      evaluate(false);
    },

    /** Allowed while the place is open, or from anywhere for 24 hours after saving. */
    moveMemories(ids: readonly string[], to: Coordinate, name: string | null) {
      const now = clock.now();
      const leaving = new Map<string, number>();
      for (const id of ids) {
        const row = memories.getMemory(db, id);
        const allowed = row && (isOpen(row.placeID) || now - row.savedAt <= tuning.correctionWindow);
        if (!allowed) throw new LockedError();
        leaving.set(row.placeID, (leaving.get(row.placeID) ?? 0) + 1);
      }
      db.transaction(() => {
        // A place that would be left empty shouldn't pull them back to where they were.
        const staying = places
          .placeSummaries(db)
          .filter((p) => p.memoryCount > (leaving.get(p.id) ?? 0))
          .map((p) => ({ id: p.id, ...p.coordinate }));
        let placeID = matchPlace(staying, to)?.id;
        if (!placeID) {
          placeID = deps.makeID();
          places.insertPlace(db, { ...to, id: placeID, name, createdAt: now });
        }
        for (const id of ids) memories.moveMemory(db, id, { ...to, placeID });
        places.deleteEmptyPlaces(db);
      });
      evaluate(false);
    },

    correctable(): Correctable[] {
      const names = new Map(places.placeSummaries(db).map((p) => [p.id, p.name]));
      const groups: Correctable[] = [];
      for (const m of memories.savedSince(db, clock.now() - tuning.correctionWindow)) {
        const last = groups.findLast((g) => g.placeID === m.placeID);
        // Newest first, so this is the time since the one before it in the same batch.
        if (last && last.savedAt - m.savedAt <= SAME_BATCH) {
          last.ids.push(m.id);
          last.savedAt = m.savedAt;
          continue;
        }
        groups.push({
          ids: [m.id],
          placeID: m.placeID,
          savedAt: m.savedAt,
          placeName: names.get(m.placeID) ?? null,
          coordinate: { latitude: m.latitude, longitude: m.longitude },
        });
      }
      return groups;
    },

    /** Works on a locked place too: it is deleted without being shown. */
    deletePlace(placeID: string) {
      const files = memories.filesAt(db, placeID);
      places.deletePlace(db, placeID);
      media.remove(files);
      evaluate(false);
    },

    renamePlace(placeID: string, name: string) {
      places.setPlaceName(db, placeID, name.trim() || null);
      publish();
    },
  };
}
