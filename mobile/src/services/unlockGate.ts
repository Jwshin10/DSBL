import type { Person } from '@/core/friends';
import { readDoodle } from '@/core/doodle';
import { distance } from '@/core/geo';
import { matchPlace } from '@/core/places';
import { tuning } from '@/core/tuning';
import type { Coordinate, Fix, LockedPlace, MemoryKind, Seal } from '@/core/types';
import { fixCanUnlock, startTrying, stepLock, type LockState } from '@/core/unlock';
import { friendPlaces, setFriendPlaceOpened } from '@/db/friends';
import * as memories from '@/db/memories';
import * as places from '@/db/places';
import { remember } from '@/db/remember';
import { getSetting, setSetting } from '@/db/settings';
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
  /** What was drawn on it, as the text in `core/doodle.ts`. */
  doodle: string | null;
  mediaUri: string | null;
  thumbnailUri: string | null;
  /** The friend who shared it; null for the user's own. */
  from: Person | null;
};

/** Content of friends' places, which has to be fetched once they are open. */
export type FriendContent = {
  status(placeID: string): 'loading' | 'ready' | 'failed';
  memories(placeID: string): OpenMemory[];
};

export type PlaceView = LockedPlace & {
  open: boolean;
  /** Locked, but close enough to see that something is there. */
  near: boolean;
  /** Metres, or null while the location is unknown. */
  distance: number | null;
  /** The friend whose place it is; null for the user's own. */
  friend: Person | null;
  /** Whether what's at a friend's place has arrived. Null while it's locked. */
  fetched: 'loading' | 'ready' | 'failed' | null;
};

type GateStatus =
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

/**
 * Decides which places are open, and is the only thing that hands memory content to screens.
 * See SPEC.md section 6.
 */
export function createUnlockGate(deps: {
  db: Db;
  clock: Clock;
  media: Pick<MediaFiles, 'uri' | 'remove'>;
  makeID: MakeID;
  friendContent?: FriendContent;
}) {
  const { db, clock, media } = deps;
  const changed = createSignal();
  const returned = createSignal<string[]>();
  const friendOpened = createSignal<string>();
  /** Places seen from outside since launch, so opening them counts as a return. */
  const seenFromOutside = new Set<string>();
  // Fixes arrive every second, but what is stored rarely changes.
  const ownPlaces = remember(db, ['place'], () => places.allPlaces(db));
  const sharedPlaces = remember(db, ['friendPlace'], () => friendPlaces(db));
  const summaries = remember(db, ['place', 'memory'], () => places.placeSummaries(db));
  /** What was handed out at open places. */
  const content = remember(db, ['place', 'memory'], () => new Map<string, OpenMemory[]>());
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
    const away = (at: Coordinate) => (fix && precise ? distance(at, fix) : null);
    const canSee =
      fix !== null && fix.accuracy >= 0 && fix.accuracy <= tuning.fallbackAccuracy &&
      clock.now() - fix.timestamp < tuning.maxFixAge;
    const near = (id: string, metres: number | null) =>
      canSee && !open.has(id) && metres !== null && metres <= tuning.viewRadius;
    const views = summaries().map((p): PlaceView => {
      const metres = away(p.coordinate);
      return {
        ...p, open: open.has(p.id), near: near(p.id, metres), distance: metres, friend: null, fetched: null,
      };
    });
    for (const p of sharedPlaces()) {
      const coordinate = { latitude: p.latitude, longitude: p.longitude };
      const metres = away(coordinate);
      views.push({
        id: p.id, name: p.name, coordinate, memoryCount: p.memoryCount,
        open: open.has(p.id),
        near: near(p.id, metres),
        distance: metres,
        friend: { id: p.ownerID, username: p.ownerName },
        seal: null,
        fetched: open.has(p.id) ? (deps.friendContent?.status(p.id) ?? 'failed') : null,
      });
    }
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
    const own = ownPlaces();
    const shared = sharedPlaces();
    const all = [...own, ...shared];
    const step = stepLock(lock, all, fix, now, precise, isNewFix);
    lock = step.state;

    const comebacks: string[] = [];
    for (const place of own) {
      if (step.opened.includes(place.id)) {
        places.setPlaceTime(db, place.id, 'lastOpenedAt', now);
        const isReturn =
          seenFromOutside.has(place.id) ||
          // Stored, so opening the app again without having left isn't another return.
          now - Math.max(place.createdAt, place.lastOpenedAt ?? 0) > tuning.minimumAway;
        if (isReturn) {
          if (place.firstReturnAt === null) {
            places.setPlaceTime(db, place.id, 'firstReturnAt', now);
          }
          comebacks.push(place.id);
        }
      }
    }
    const reached: string[] = [];
    for (const place of shared) {
      if (!step.opened.includes(place.id)) continue;
      if (place.openedAt === null || seenFromOutside.has(place.id)) comebacks.push(place.id);
      if (place.openedAt === null) setFriendPlaceOpened(db, place.id, now);
      reached.push(place.id);
    }
    for (const id of step.opened) seenFromOutside.delete(id);
    for (const place of all) {
      if (
        // Nearly every place, on every fix.
        !seenFromOutside.has(place.id) &&
        !lock.openIDs.includes(place.id) &&
        fix.accuracy <= tuning.usableAccuracy &&
        distance(place, fix) > tuning.awayDistance
      ) {
        seenFromOutside.add(place.id);
      }
    }
    publish();
    for (const id of reached) friendOpened.emit(id);
    if (comebacks.length > 0) returned.emit(comebacks);
  }

  const namedByUser = () => getSetting(db, 'namedPlaces');
  /** Remembers which names were typed, leaving out places that are gone. */
  function setNamedByUser(placeID: string, named: boolean) {
    const known = new Set(places.allPlaces(db).map((p) => p.id));
    const others = namedByUser().filter((id) => id !== placeID && known.has(id));
    setSetting(db, 'namedPlaces', named ? [...others, placeID] : others);
  }

  const isOpen = (placeID: string) => running && lock.openIDs.includes(placeID);

  function requireOpenMemory(id: string) {
    const row = memories.getMemory(db, id);
    if (!row || !isOpen(row.placeID)) throw new LockedError();
    return row;
  }

  /** A memory of the user's own, as screens get it. */
  const opened = (row: memories.MemoryRow): OpenMemory => ({
    id: row.id,
    placeID: row.placeID,
    kind: row.kind,
    capturedAt: row.capturedAt,
    timeZoneID: row.timeZoneID,
    heading: row.heading,
    note: row.note,
    doodle: row.doodle,
    mediaUri: row.mediaFilename && media.uri(row.mediaFilename),
    thumbnailUri: row.thumbnailFilename && media.uri(row.thumbnailFilename),
    from: null,
  });

  return {
    subscribe: changed.subscribe,
    /** Fires when the user comes back to a place and it opens. */
    onReturn: returned.subscribe,
    /** A friend's place opened, so its content can be fetched. */
    onFriendOpened: friendOpened.subscribe,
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
      content().clear();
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
      if (snapshot.places.some((p) => p.id === placeID && p.friend)) {
        return deps.friendContent?.memories(placeID) ?? [];
      }
      const known = content().get(placeID);
      if (known) return known;
      const found = memories.memoriesAt(db, placeID).map(opened);
      content().set(placeID, found);
      return found;
    },

    setNote(id: string, note: string) {
      requireOpenMemory(id);
      memories.setNote(db, id, note.trim() || null);
      publish();
    },

    setDoodle(id: string, doodle: string | null) {
      requireOpenMemory(id);
      memories.setDoodle(db, id, readDoodle(doodle) ? doodle : null);
      publish();
    },

    /**
     * A memory saved moments ago, open or not: its maker has only just seen it. Only for the screen
     * that says it was saved (`features/saving/Sealed.tsx`); nothing else may call this.
     */
    justSaved(id: string): OpenMemory | null {
      const row = memories.getMemory(db, id);
      // Either way round, so turning the phone's clock back doesn't bring older ones out.
      return row && Math.abs(clock.now() - row.savedAt) < tuning.editAfterSave ? opened(row) : null;
    },

    /**
     * Writing reveals nothing, so it is allowed for as long as a location can be corrected, and an
     * editor left open doesn't lose its work. After that the place has to be open.
     */
    editJustSaved(id: string, edit: { note: string | null; doodle: string | null }) {
      const row = memories.getMemory(db, id);
      if (!row || !(isOpen(row.placeID) || clock.now() - row.savedAt <= tuning.correctionWindow)) {
        throw new LockedError();
      }
      const note = edit.note?.trim() || null;
      db.transaction(() => {
        // A note memory is nothing without its text.
        if (note !== null || row.kind !== 'note') memories.setNote(db, id, note);
        memories.setDoodle(db, id, readDoodle(edit.doodle) ? edit.doodle : null);
      });
      publish();
    },

    /**
     * Throws away what was just saved, for the same screen as `justSaved`. Like `deletePlace` it shows
     * nothing, so it needs no open place.
     */
    discardJustSaved(ids: readonly string[]) {
      const rows = ids.flatMap((id) => memories.getMemory(db, id) ?? []);
      db.transaction(() => {
        for (const row of rows) memories.deleteMemory(db, row.id);
        places.deleteEmptyPlaces(db);
      });
      media.remove(rows.flatMap((row) => memories.filesOf(row)));
      evaluate(false);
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
        let named = false;
        // A place that would be left empty shouldn't pull them back to where they were.
        const staying = places
          .placeSummaries(db)
          .filter((p) => p.memoryCount > (leaving.get(p.id) ?? 0))
          .map((p) => ({ id: p.id, ...p.coordinate }));
        let placeID = matchPlace(staying, to)?.id;
        if (!placeID) {
          placeID = deps.makeID();
          // The whole place moves, so a name and a seal the user gave it move along.
          const [from] = leaving.size === 1 ? [...leaving.keys()] : [];
          const old = from !== undefined && !staying.some((p) => p.id === from) ? places.getPlace(db, from) : null;
          const typed = old && namedByUser().includes(old.id) ? old.name : null;
          places.insertPlace(db, { ...to, id: placeID, name: typed ?? name, createdAt: now });
          if (old?.seal) places.setPlaceSeal(db, placeID, old.seal);
          named = typed !== null;
        }
        for (const id of ids) memories.moveMemory(db, id, { ...to, placeID });
        places.deleteEmptyPlaces(db);
        if (named) setNamedByUser(placeID, true);
      });
      evaluate(false);
    },

    correctable(): Correctable[] {
      // Screens ask on every fix, so the places come from what is remembered.
      const names = new Map(summaries().map((p) => [p.id, p.name]));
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

    /** Works on a locked place too: the seal is the user's own symbol. */
    setSeal(placeID: string, seal: Seal | null) {
      places.setPlaceSeal(db, placeID, seal);
      publish();
    },

    renamePlace(placeID: string, name: string) {
      const typed = name.trim() || null;
      db.transaction(() => {
        places.setPlaceName(db, placeID, typed);
        setNamedByUser(placeID, typed !== null);
      });
      publish();
    },
  };
}
