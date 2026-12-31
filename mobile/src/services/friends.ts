import { mapCaptions } from '@/core/doodle';
import { friendPlaceID, type Friend, type FriendPin, type Person } from '@/core/friends';
import { tuning } from '@/core/tuning';
import type { Coordinate, LocationSource, MemoryKind, Place } from '@/core/types';
import { hasRude, maskRude, rudeUsername } from '@/core/words';
import * as friendsDb from '@/db/friends';
import { allMemories, getMemory, memoryCount, sharedMemories, type MemoryRow } from '@/db/memories';
import { allPlaces, getPlace } from '@/db/places';
import { remember } from '@/db/remember';
import { getSetting, setSetting } from '@/db/settings';
import type { Db, Table } from '@/db/types';

import { atMostEvery } from './atMostEvery';
import { inParallel } from './parallel';
import type { Clock, MediaFiles } from './ports';
import { restoreMemory } from './restore';
import { createSignal } from './signal';
import type { FriendContent, OpenMemory } from './unlockGate';

export type Overview = {
  username: string | null;
  /** The user's own. Null until chosen; missing until the server has had supabase/profiles.sql. */
  avatar?: string | null;
  about?: string | null;
  friends: Friend[];
  /** People who asked the user. */
  incoming: Person[];
  /** People the user asked. */
  outgoing: Person[];
  blocked: Person[];
  /** How many of the user's memories are backed up. */
  backup: number;
};
export type RequestResult = 'sent' | 'accepted' | 'already' | 'not_found' | 'self' | 'too_many';
type SendCodeResult = 'sent' | 'tooMany' | 'invalid';

export type SharedMemory = {
  id: string;
  place_id: string;
  place_name: string | null;
  latitude: number;
  longitude: number;
  kind: MemoryKind;
  captured_at: number;
  time_zone: string;
  heading: number | null;
  note: string | null;
  media_path: string | null;
  thumbnail_path: string | null;
  /** Left out when nothing is drawn; missing from a server without supabase/doodles.sql. */
  doodle?: string | null;
};
export type FriendMemory = Omit<SharedMemory, 'place_id' | 'place_name' | 'latitude' | 'longitude'>;

/** What restoring a memory needs besides what friends see. The server never shows it to them. */
export type BackupDetails = {
  saved_at: number;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  source: LocationSource;
  asset: string | null;
  place_created_at: number;
};
export type BackedUpMemory = SharedMemory & { details: BackupDetails; people: string[] };

export class TooLargeError extends Error {
  constructor() {
    super('File is too large for the server');
    this.name = 'TooLargeError';
  }
}

/** The server doesn't take this kind of file. */
export class UnsupportedError extends Error {
  constructor() {
    super('The server doesn’t take this kind of file');
    this.name = 'UnsupportedError';
  }
}

/** The user's space on the server is used up. */
export class NoRoomError extends Error {
  constructor() {
    super('No room left on the server');
    this.name = 'NoRoomError';
  }
}

/** Nearby was asked from more spots in a day than the server allows. */
export class TooManySpotsError extends Error {
  constructor() {
    super('Looked from too many spots');
    this.name = 'TooManySpotsError';
  }
}

/** Why a memory can't be sent, if trying again won't help by itself. */
function problemOf(error: unknown): friendsDb.ShareRow['problem'] {
  if (error instanceof TooLargeError) return 'tooLarge';
  if (error instanceof UnsupportedError) return 'unsupported';
  return error instanceof NoRoomError ? 'noRoom' : null;
}

/** The server. Everything rejects when it can't be reached. */
export interface Backend {
  /** False until the app is built with a server's address. */
  configured: boolean;
  /** The signed-in account, from the phone's own storage. */
  account(): Promise<string | null>;
  sendCode(email: string): Promise<SendCodeResult>;
  /** The account, or null if the code is wrong or too old. */
  verifyCode(email: string, code: string): Promise<string | null>;
  /** The account, or null if they don't match. Only for accounts given a password by hand. */
  signInWithPassword(email: string, password: string): Promise<string | null>;
  /** The address signed in with, as this phone remembers it. */
  email(): Promise<string | null>;
  signOut(): Promise<void>;
  /** Every other phone signed in to the account. What they hold already can work for up to an hour. */
  signOutOthers(): Promise<void>;
  deleteAccount(): Promise<void>;

  overview(): Promise<Overview>;
  setUsername(name: string): Promise<'ok' | 'taken' | 'invalid'>;
  setAvatar(code: string): Promise<void>;
  setAbout(text: string): Promise<void>;
  requestFriend(username: string): Promise<RequestResult>;
  answerFriend(id: string, accept: boolean): Promise<void>;
  removeFriend(id: string): Promise<void>;
  block(id: string): Promise<void>;
  unblock(id: string): Promise<void>;
  /** Throws TooManySpotsError if asked from too many. */
  nearby(at: Coordinate): Promise<Person[]>;
  stopNearby(): Promise<void>;

  /**
   * Succeeds if the file is there already. Throws TooLargeError or UnsupportedError if it never can
   * be, and NoRoomError if the user's space is used up.
   */
  upload(path: string, uri: string): Promise<void>;
  /** Whether the user has space left. */
  hasRoom(): Promise<boolean>;
  /** Stores or updates a memory, for these friends and as a backup, for either or both. */
  save(memory: SharedMemory & { details: BackupDetails | null }, people: string[], backup: boolean): Promise<void>;
  /** Everything that is backed up. */
  backup(): Promise<BackedUpMemory[]>;
  /** Removes one memory, or all of them, with the files. Friends lose it too. */
  remove(memoryID?: string): Promise<void>;
  friendPlaces(): Promise<FriendPin[]>;
  openFriendPlace(ownerID: string, placeID: string, at: Coordinate): Promise<FriendMemory[]>;
  hideFriendPlace(ownerID: string, placeID: string): Promise<void>;
  report(memoryID: string): Promise<void>;
  /** A local copy of the user's own file, or one at a friend's place that was just opened. */
  download(path: string): Promise<string>;
  /** Removes everything downloaded. */
  clearDownloads(): void;
}

export type FriendsState = {
  configured: boolean;
  accountID: string | null;
  overview: Overview | null;
  /** The user's memories that friends should have but don't yet. */
  waiting: number;
  /** Videos too large to share. */
  tooLarge: number;
  /** Videos of a kind the server doesn't take. */
  unsupported: number;
  /** Memories that wait for the user to make room on the server. */
  noRoom: number;
  backup: BackupState;
};

export type BackupState = {
  on: boolean;
  /** Memories on this phone. */
  total: number;
  /** Not backed up yet. */
  waiting: number;
  /** Videos too large to back up. */
  tooLarge: number;
  unsupported: number;
  noRoom: number;
  /** Still to come back to this phone; null if that isn't known yet. */
  restoring: number | null;
  /** Copies that should be gone from the server but aren't yet. */
  removing: number;
};

/** What the user has shared with one friend at one of their places. Never says what it is. */
export type SharedPlace = {
  placeID: string;
  /** Memories the friend has, or will once they are sent. */
  count: number;
  /** Memories no longer shared that the server hasn't been told about yet. */
  stopping: number;
};

/** Who one of the user's memories is for, and how far the server has got. */
export type ShareState = {
  /** Friends chosen for it. */
  people: string[];
  /** Those of them the server already lets open it, perhaps without the latest change. */
  has: string[];
  /** Taken off it, but the server still lets them open it. */
  removing: string[];
  /** `stopping`: nobody is chosen any more, and the server hasn't been told. */
  status: 'sent' | 'waiting' | 'stopping' | NonNullable<friendsDb.ShareRow['problem']>;
};

/** A memory the server has yet to be told about. `want` is false if it should be gone from there. */
type Todo = { id: string; want: boolean; people: string[]; gone: boolean; rank: number };

/** What is sent first: the lowest. */
const RANK = { takeBack: 0, remove: 1, share: 2, unheard: 3, backup: 4 };

/**
 * What other people wrote is cleaned as it arrives, not as it is sent: a shared memory is also its
 * owner's backup, which has to come back word for word.
 */
function withoutRude(overview: Overview): Overview {
  return { ...overview, friends: overview.friends.map((f) => (f.about ? { ...f, about: maskRude(f.about) } : f)) };
}

/** Memories at a friend's place fetched at the same time. */
const DOWNLOADS = 3;

/** While memories come back, the places are read again at most this often, in ms. */
const RESTORED_EVERY = 1000;

/** Where everything that sharing and backup are about is kept. */
const TABLES: readonly Table[] = ['place', 'memory', 'share'];

export type Friends = ReturnType<typeof createFriends>;

/**
 * Accounts, friends, sharing and backup. A memory leaves the phone only if the user shared it or
 * turned on backup. What the server was last sent is kept in the database, so it catches up after
 * being offline, and follows later edits and deletions.
 */
export function createFriends(deps: {
  db: Db;
  backend: Backend;
  clock: Clock;
  media: Pick<MediaFiles, 'uri' | 'adopt' | 'remove'>;
  /** Friends' places changed, or their content arrived. */
  onPlaces: () => void;
  /** Memories came back from the backup, as many as could. */
  onRestored: () => void;
}) {
  const { db, backend } = deps;
  const changed = createSignal();
  const content = new Map<string, { status: 'loading' | 'ready' | 'failed'; memories: OpenMemory[] }>();
  /** Friends' places being fetched right now. */
  const fetching = new Set<string>();
  /** Files that arrived since launch, so a memory the server then refuses doesn't send them again. */
  const uploaded = new Set<string>();
  /** The last time friends and their places were asked for, not all of it arrived. */
  let behind = false;
  /** Counts questions about friends, and the latest one answered, as answers can arrive out of order. */
  let overviewsAsked = 0;
  let overviewAnswered = 0;
  // Asked for many times with every memory sent, and hardly ever written.
  const knownFriends = remember(db, ['setting'], () => getSetting(db, 'friends'));
  const knownBackup = remember(db, ['setting'], () => getSetting(db, 'backup'));
  // Known before the server answers, so friends are there when the app opens offline.
  let accountID = knownFriends()?.accountID ?? null;
  /** Friends named in a save that was never acknowledged, by memory. The server may have it. */
  const unacknowledged = new Map<string, string[]>();
  /** Memories in the backup that aren't on this phone; null until counted. */
  let toRestore: number | null = null;
  /** What `compare` found last, and how often its tables had been written to by then. */
  let compared: (ReturnType<typeof compareAll> & { at: number; accountID: string; on: boolean }) | null = null;
  let snapshot = build();
  let published = stamp(snapshot);

  /** The backup, if it is on for the signed-in account. */
  function backupOn() {
    const backup = knownBackup();
    return backup && backup.accountID === accountID ? backup : null;
  }

  function build(): FriendsState {
    const known = knownFriends();
    const { on, total, todo, stuck } = compare();
    const shared = stuck.filter((share) => share.people !== '[]');
    return {
      configured: backend.configured,
      accountID,
      overview: known && known.accountID === accountID ? known : null,
      waiting: todo.filter((t) => t.want && t.people.length > 0).length,
      ...countProblems(shared),
      backup: {
        on,
        total,
        waiting: on ? todo.filter((t) => t.want).length : 0,
        ...countProblems(on ? stuck : []),
        restoring: backupOn()?.restoring ? toRestore : 0,
        removing: todo.filter((t) => !t.want).length,
      },
    };
  }
  function countProblems(shares: readonly friendsDb.ShareRow[]) {
    const count = (problem: friendsDb.ShareRow['problem']) => shares.filter((s) => s.problem === problem).length;
    return { tooLarge: count('tooLarge'), unsupported: count('unsupported'), noRoom: count('noRoom') };
  }
  /** Screens read shares and memories through here too, so a write to those counts as a change. */
  function stamp(state: FriendsState) {
    return `${db.writes(TABLES)} ${JSON.stringify(state)}`;
  }
  /** Tells screens, unless there is nothing new for them to draw. */
  function publish() {
    const next = build();
    const now = stamp(next);
    if (now === published) return;
    published = now;
    snapshot = next;
    changed.emit();
  }

  /** What the server has yet to be told. */
  function compare() {
    if (!accountID) return { on: false, total: 0, todo: [], stuck: [] };
    const on = backupOn() !== null;
    const at = db.writes(TABLES);
    if (compared?.at !== at || compared.accountID !== accountID || compared.on !== on) {
      compared = { ...compareAll(accountID, on), at, accountID, on };
    }
    // Without backup or anything shared, the memories aren't even counted.
    const total = on || compared.shared.size > 0 ? compared.memories : 0;
    return { on, total, todo: compared.todo, stuck: compared.stuck };
  }

  /** Reads at once what it needs: there can be thousands. */
  function compareAll(accountID: string, on: boolean) {
    const shares = new Map(friendsDb.sharesOf(db, accountID).map((s) => [s.memoryID, s]));
    const todo: Todo[] = [];
    /** What can't be sent. */
    const stuck: friendsDb.ShareRow[] = [];
    const found = { memories: 0, shared: new Set(shares.keys()), todo, stuck };
    if (!on && shares.size === 0) return found;
    // With backup off only the shared ones matter, and they are usually few of many.
    const rows = on ? allMemories(db) : sharedMemories(db, accountID);
    const memories = new Map(rows.map((m) => [m.id, m]));
    const places = new Map(allPlaces(db).map((p) => [p.id, p]));
    found.memories = on ? rows.length : memoryCount(db);
    for (const id of new Set([...shares.keys(), ...(on ? memories.keys() : [])])) {
      const row = memories.get(id) ?? null;
      consider(found, id, shares.get(id) ?? null, row, row && (places.get(row.placeID) ?? null), on);
    }
    return found;
  }

  /** Notes what, if anything, is to be done about one memory. */
  function consider(
    found: { todo: Todo[]; stuck: friendsDb.ShareRow[] },
    id: string, share: friendsDb.ShareRow | null, row: MemoryRow | null, place: Place | null, on: boolean,
  ) {
    const people = share ? (JSON.parse(share.people) as string[]) : [];
    const want = wanted(row, place, people, on);
    if (want && share?.problem) found.stuck.push(share);
    else if (!want || share?.sent !== want.key) {
      const gone = row === null;
      found.todo.push({ id, want: want !== null, people, gone, rank: rankOf(id, share, people, want !== null, gone) });
    }
  }

  function rankOf(id: string, share: friendsDb.ShareRow | null, people: string[], want: boolean, gone: boolean) {
    // Someone loses access, or may have it from a send that was never acknowledged.
    const may = [...sentPeople(share?.sent ?? null), ...(unacknowledged.get(id) ?? [])];
    if (may.some((person) => !people.includes(person))) return RANK.takeBack;
    // Nobody is chosen and the server never answered. A removal is quick; a backup upload may not be,
    // and is all this usually is: one that failed.
    const unheard = share !== null && share.sent === null && people.length === 0;
    if (unheard && !want) return RANK.takeBack;
    if (gone) return RANK.remove;
    // One that just came back from the backup has nothing new for friends.
    const restored = share?.sent === JSON.stringify([null, people]);
    if (people.length > 0 && !restored) return RANK.share;
    return unheard ? RANK.unheard : RANK.backup;
  }

  /**
   * Makes a write that is about one memory only, then looks again at just that one. Reading
   * everything after each of thousands of memories would make sending and restoring crawl.
   */
  function writeAbout(me: string, memoryID: string, write: () => void) {
    const on = backupOn() !== null;
    // Only if nothing else has been written since, and it is still the same account.
    const current =
      accountID === me && compared?.accountID === me && compared.on === on && compared.at === db.writes(TABLES);
    const known = current && (on || compared!.shared.size > 0) ? compared : null;
    const had = known !== null && getMemory(db, memoryID) !== null;
    write();
    if (!known) return;
    const share = friendsDb.getShare(db, me, memoryID);
    const row = getMemory(db, memoryID);
    const found = {
      todo: known.todo.filter((t) => t.id !== memoryID),
      stuck: known.stuck.filter((s) => s.memoryID !== memoryID),
    };
    if (share || (on && row)) consider(found, memoryID, share, row, row && getPlace(db, row.placeID), on);
    // One that was waiting already keeps its turn.
    const turn = known.todo.findIndex((t) => t.id === memoryID);
    if (turn >= 0 && found.todo.length === known.todo.length) found.todo.splice(turn, 0, found.todo.pop()!);
    if (share) known.shared.add(memoryID);
    else known.shared.delete(memoryID);
    compared = {
      ...known, ...found,
      memories: known.memories + Number(row !== null) - Number(had),
      at: db.writes(TABLES),
    };
  }

  /** What the server should have; null if nothing, because the memory or every reason is gone. */
  function wanted(row: MemoryRow | null, place: Place | null, people: string[], backup: boolean) {
    if (!row || !place || (people.length === 0 && !backup)) return null;
    const details: BackupDetails | null = backup
      ? {
          saved_at: row.savedAt,
          latitude: row.latitude,
          longitude: row.longitude,
          accuracy: row.horizontalAccuracy,
          source: row.locationSource,
          asset: row.sourceAssetID,
          place_created_at: place.createdAt,
        }
      : null;
    const memory = {
      id: row.id,
      place_id: place.id,
      place_name: place.name,
      latitude: place.latitude,
      longitude: place.longitude,
      kind: row.kind,
      captured_at: row.capturedAt,
      time_zone: row.timeZoneID,
      heading: row.heading,
      note: row.note,
      media_path: pathFor(row, 'mediaFilename'),
      thumbnail_path: pathFor(row, 'thumbnailFilename'),
      details,
      // Only when there is one: a new property would change every key and send everything again.
      ...(row.doodle ? { doodle: row.doodle } : null),
    };
    return { row, memory, people, backup, key: JSON.stringify([memory, people, backup]) };
  }

  /** The same for one memory, read just before it is sent. */
  function wantedNow(me: string, memoryID: string) {
    const share = friendsDb.getShare(db, me, memoryID);
    const row = getMemory(db, memoryID);
    const place = row && getPlace(db, row.placeID);
    const people = share ? (JSON.parse(share.people) as string[]) : [];
    return { share, people, want: wanted(row, place, people, backupOn() !== null) };
  }

  function pathFor(row: MemoryRow, field: 'mediaFilename' | 'thumbnailFilename') {
    const name = row[field];
    if (!name) return null;
    const extension = name.slice(name.lastIndexOf('.')).toLowerCase();
    return `${accountID}/${row.id}/${field === 'mediaFilename' ? 'media' : 'thumbnail'}${extension}`;
  }

  // One at a time. A change during a run starts another.
  let syncing: Promise<void> | null = null;
  let again = false;
  /** Set while everything is being removed, so nothing is sent behind its back. */
  let halted = false;
  /** The server said there is no room, so no other file is sent for nothing. */
  let full = false;
  /** Grows with each thing sent or taken off, which can change how many copies the server has. */
  let sends = 0;

  /** Brings the server and the phone up to date with each other. Rejects if anything is left to do; safe to repeat. */
  function sync(): Promise<void> {
    if (syncing) {
      again = true;
      return syncing;
    }
    syncing = (async () => {
      do {
        again = false;
        await send();
      } while (again);
    })().finally(() => {
      syncing = null;
      publish();
    });
    return syncing;
  }

  async function send() {
    const me = accountID;
    if (!me || halted) return;
    let failure: unknown = null;
    /** Each is tried once, unless who it is for changes or it is deleted. */
    const tried = new Map<string, string>();
    const versionOf = (todo: Todo) => JSON.stringify([todo.people, todo.gone]);
    /** The most urgent job each time, as more can have been asked for during the last one. */
    async function sendJobs(last: number) {
      for (;;) {
        if (accountID !== me || halted) return;
        let next: Todo | null = null;
        for (const todo of compare().todo) {
          if (todo.rank > last || (next && todo.rank >= next.rank)) continue;
          if (tried.get(todo.id) !== versionOf(todo)) next = todo;
        }
        if (!next) return;
        tried.set(next.id, versionOf(next));
        try {
          await sendOne(me!, next.id);
        } catch (error) {
          // One that can't be sent mustn't hold up the others, unless nothing can be.
          failure = error;
          await refreshOverview();
        }
        sends++;
        publish();
      }
    }
    full = false;
    if (backupOn()?.restoring) {
      try {
        await restore(me, () => sendJobs(RANK.share));
      } catch (error) {
        failure = error;
      }
    }
    // Room can have been made since, here or by a higher limit. Checked first, as files can be large.
    if (compare().stuck.some((share) => share.problem === 'noRoom') && (await backend.hasRoom().catch(() => false))) {
      if (accountID !== me || halted) return;
      friendsDb.forgetNoRoom(db, me);
    }
    full = false;
    await sendJobs(RANK.backup);
    if (failure) throw failure;
  }

  async function sendOne(me: string, memoryID: string) {
    const { share, people, want } = wantedNow(me, memoryID);
    if (!want) {
      if (!share) return;
      await removeCopies(memoryID);
      unacknowledged.delete(memoryID);
      full = false;
      // Others may fit now.
      if (compare().stuck.some((other) => other.problem === 'noRoom')) again = true;
      // Unless it is wanted again in the meantime. Then everything has to be sent again.
      const now = wantedNow(me, memoryID);
      writeAbout(me, memoryID, () => {
        friendsDb.deleteShare(db, me, memoryID);
        if (now.want) {
          friendsDb.setSharePeople(db, me, memoryID, now.people);
          again = true;
        }
      });
      return;
    }
    if (share?.problem || share?.sent === want.key) return;
    // Before anything is sent, so it is known to need removing if the memory is deleted.
    if (!share) writeAbout(me, memoryID, () => friendsDb.setSharePeople(db, me, memoryID, people));
    try {
      // A video can turn out to be too large. Then its thumbnail has no business on the server.
      const together = want.row.kind === 'video' ? 1 : 2;
      await inParallel(['mediaFilename', 'thumbnailFilename'] as const, together, async (field) => {
        const path = pathFor(want.row, field);
        if (!path || share?.sent || uploaded.has(path)) return;
        if (full) throw new NoRoomError();
        await backend.upload(path, deps.media.uri(want.row[field]!));
        uploaded.add(path);
      });
      if (want.people.length > 0) {
        unacknowledged.set(memoryID, [...(unacknowledged.get(memoryID) ?? []), ...want.people]);
      }
      await backend.save(want.memory, want.people, want.backup);
      unacknowledged.delete(memoryID);
      writeAbout(me, memoryID, () => friendsDb.setShareSent(db, me, memoryID, want.key));
    } catch (error) {
      const problem = problemOf(error);
      if (!problem) throw error;
      if (problem === 'noRoom') full = true;
      writeAbout(me, memoryID, () => friendsDb.setShareProblem(db, me, memoryID, problem));
    }
  }

  /** Takes one memory, or all of them, off the server. */
  async function removeCopies(memoryID?: string) {
    // First, as the files can be gone even if this fails.
    for (const path of uploaded) if (!memoryID || path.includes(`/${memoryID}/`)) uploaded.delete(path);
    await backend.remove(memoryID);
  }

  /** Brings back what is in the backup but not on this phone, one at a time. */
  async function restore(me: string, sendUrgent: () => Promise<void>) {
    await sendUrgent();
    const missing = (await backend.backup()).filter(
      // One that was sent from here and is gone was deleted; its copy is about to be removed.
      (m) => !getMemory(db, m.id) && !friendsDb.getShare(db, me, m.id),
    );
    toRestore = missing.length;
    publish();
    let failure: unknown = null;
    // Every place is read again each time, too much to do for each of thousands of memories.
    const placed = atMostEvery(RESTORED_EVERY, deps.onPlaces);
    for (const memory of missing) {
      await sendUrgent();
      const stopped = () => accountID !== me || halted || !backupOn();
      if (stopped()) return;
      try {
        const record = (write: () => void) => writeAbout(me, memory.id, write);
        await restoreMemory({ db, me, media: deps.media, download: backend.download, stopped, record }, memory);
        toRestore--;
      } catch (error) {
        failure = error;
        await refreshOverview();
      }
      placed();
      publish();
    }
    if (missing.length > 0) deps.onRestored();
    if (failure) throw failure;
    if (accountID === me && backupOn()) setSetting(db, 'backup', { accountID: me, restoring: false });
  }

  /** Waits for what is being sent, then does the work with nothing else going on. */
  async function alone(work: () => Promise<void>) {
    halted = true;
    try {
      await syncing?.catch(() => undefined);
      await work();
    } finally {
      halted = false;
      sends++;
    }
  }

  function setPins(pins: FriendPin[]) {
    friendsDb.setFriendPins(db, pins);
    const known = new Set(pins.map((p) => friendPlaceID(p.owner.id, p.placeID)));
    for (const id of content.keys()) if (!known.has(id)) content.delete(id);
    deps.onPlaces();
  }

  async function refreshOverview() {
    const me = accountID;
    if (!me) return;
    const asked = ++overviewsAsked;
    const overview = withoutRude(await backend.overview());
    // An answer from before the one already shown could miss someone who has just become a friend.
    if (accountID !== me || asked < overviewAnswered) return;
    overviewAnswered = asked;
    const before = knownFriends();
    setSetting(db, 'friends', { ...overview, accountID: me });
    publish();
    const lost = noLongerSharedWith(me, before?.accountID === me ? before.friends : [], overview.friends);
    if (lost.length > 0) dropPeople(lost);
  }

  /**
   * People something is still shared with here though the friendship ended, perhaps by their doing.
   * The server has let go of it, and becoming friends again mustn't bring it back.
   */
  function noLongerSharedWith(me: string, before: readonly Friend[], now: readonly Friend[]): string[] {
    const since = new Map(before.map((f) => [f.id, f.since]));
    const still = new Set(
      now
        // A later start means it ended and began again while nobody was looking.
        .filter((f) => since.get(f.id) === undefined || f.since === undefined || since.get(f.id) === f.since)
        .map((f) => f.id),
    );
    const people = friendsDb.sharedPeople(db, me).flatMap((share) => JSON.parse(share.people) as string[]);
    return [...new Set(people)].filter((id) => !still.has(id));
  }

  /** Copies removed since the server last said how many there are. */
  async function recount() {
    if (!backupOn() && snapshot.overview?.backup) await refreshOverview();
  }

  async function refreshPlaces() {
    const me = accountID;
    if (!me || !snapshot.overview?.username) return;
    const pins = await backend.friendPlaces();
    if (accountID === me) setPins(pins.map((pin) => ({ ...pin, name: pin.name && maskRude(pin.name) })));
  }

  async function refresh() {
    if (!backend.configured) return;
    let unread = 2;
    const sentBefore = sends;
    const read = async (work: () => Promise<void>) => {
      await work();
      if (--unread === 0) behind = false;
    };
    try {
      const account = await backend.account();
      if (account !== accountID) {
        if (!account) forget();
        else {
          accountID = account;
          publish();
        }
      }
      if (!accountID) {
        behind = false;
        return;
      }
      // Without a username there are no friends yet. With one, their places needn't wait for the rest.
      const known = Boolean(snapshot.overview?.username);
      await inParallel([
        ...(known ? [() => read(refreshPlaces)] : []),
        async () => {
          await read(refreshOverview);
          await Promise.all([known ? null : read(refreshPlaces), sync()]);
        },
      ], 2, (work) => work());
    } catch (error) {
      // Not if only sending failed: that is known from what is waiting.
      if (unread > 0) behind = true;
      throw error;
    }
    // Sync may just have removed copies that were counted before it did.
    if (sends !== sentBefore) await recount();
  }

  /** Forgets the account on this phone. What was shared stays with friends. */
  function forget() {
    accountID = null;
    content.clear();
    backend.clearDownloads();
    setSetting(db, 'friends', null);
    setPins([]);
    publish();
  }

  /** Remembers where a sign-in code went, so it can still be typed after leaving the screen. */
  function awaitCode(email: string | null) {
    setSetting(db, 'signInCode', email === null ? null : { email, sentAt: deps.clock.now() });
  }

  /** Whether there was an account to sign in to. */
  async function signedIn(account: string | null): Promise<boolean> {
    if (!account) return false;
    awaitCode(null);
    accountID = account;
    publish();
    await refreshOverview();
    await refreshPlaces();
    return true;
  }

  /** Runs a change on the server, then reads the result. */
  async function change<T>(work: () => Promise<T>): Promise<T> {
    const result = await work();
    await refreshOverview();
    return result;
  }

  const friendContent: FriendContent = {
    status: (id) => content.get(id)?.status ?? 'loading',
    memories: (id) => content.get(id)?.memories ?? [],
  };

  return {
    subscribe: changed.subscribe,
    getSnapshot: () => snapshot,
    friendContent,
    sync,

    /** When the app opens or comes back. */
    refresh,
    /** Whether friends or their places still have to be asked for again, with `refresh`. */
    isBehind: () => behind,

    /** What had no signal, tried again. */
    async retry() {
      await sync();
      await recount();
    },

    async sendCode(email: string): Promise<SendCodeResult> {
      const result = await backend.sendCode(email);
      if (result === 'sent') awaitCode(email);
      return result;
    },
    /** The address a code was sent to, while that code can still work. */
    codeSentTo(): string | null {
      const sent = getSetting(db, 'signInCode');
      return sent && deps.clock.now() - sent.sentAt < tuning.signInCodeLife ? sent.email : null;
    },
    /** The user says they have a code for this address, or with null, that they want another one. */
    awaitCode,
    verifyCode: async (email: string, code: string) => signedIn(await backend.verifyCode(email, code)),
    signInWithPassword: async (email: string, password: string) =>
      signedIn(await backend.signInWithPassword(email, password)),
    async setUsername(name: string): Promise<'ok' | 'taken' | 'invalid' | 'rude'> {
      return rudeUsername(name) ? 'rude' : change(() => backend.setUsername(name));
    },
    setAvatar: (code: string) => change(() => backend.setAvatar(code)),
    async setAbout(text: string): Promise<'ok' | 'rude'> {
      if (hasRude(text)) return 'rude';
      await change(() => backend.setAbout(text));
      return 'ok';
    },
    async signOut() {
      await backend.signOut();
      forget();
    },
    signOutOthers: () => backend.signOutOthers(),
    email: () => backend.email(),
    async deleteAccount() {
      const me = accountID;
      if (!me) return;
      await alone(async () => {
        await removeCopies();
        // Already true, even if the next step fails.
        friendsDb.deleteShares(db, me);
        if (backupOn()) setSetting(db, 'backup', null);
        publish();
        await backend.deleteAccount();
      });
      await backend.signOut().catch(() => undefined);
      forget();
    },

    refreshOverview,
    requestFriend: (username: string) => change(() => backend.requestFriend(username)),
    async answerFriend(id: string, accept: boolean) {
      await change(() => backend.answerFriend(id, accept));
    },
    async removeFriend(id: string) {
      await change(() => backend.removeFriend(id));
      dropPeople([id]);
      await refreshPlaces();
    },
    async block(id: string) {
      await change(() => backend.block(id));
      dropPeople([id]);
      await refreshPlaces();
    },
    unblock: (id: string) => change(() => backend.unblock(id)),
    nearby: backend.nearby,
    stopNearby: backend.stopNearby,

    /** Friends a memory is shared with, or will be. */
    sharedWith(memoryID: string): string[] {
      const share = accountID && friendsDb.getShare(db, accountID, memoryID);
      return share ? (JSON.parse(share.people) as string[]) : [];
    },
    /** Null if it is for nobody and the server knows that, or nobody is signed in. */
    shareState(memoryID: string): ShareState | null {
      if (!accountID) return null;
      const { share, people, want } = wantedNow(accountID, memoryID);
      if (!share) return null;
      const told = sentPeople(share.sent);
      const has = people.filter((id) => told.includes(id));
      const removing = told.filter((id) => !people.includes(id));
      if (people.length === 0) {
        // Never acknowledged, the server may still have it. With backup on, such a row is only a copy.
        const stopping = removing.length > 0 || (share.sent === null && !backupOn());
        return stopping ? { people, has, removing, status: 'stopping' } : null;
      }
      const status = share.sent === want?.key ? 'sent' : (share.problem ?? 'waiting');
      return { people, has, removing, status };
    },
    /** The user's places with something shared with this friend, or still being taken back. */
    sharedPlaces(friendID: string): SharedPlace[] {
      if (!accountID) return [];
      const places = new Map<string, SharedPlace>();
      for (const share of friendsDb.placedSharesWith(db, accountID, friendID)) {
        const shared = (JSON.parse(share.people) as string[]).includes(friendID);
        // Too large to send, so the friend never gets it.
        if (shared ? share.problem && !share.sent : !sentPeople(share.sent).includes(friendID)) continue;
        const { placeID } = share;
        if (!placeID) continue;
        const place = places.get(placeID) ?? { placeID, count: 0, stopping: 0 };
        place[shared ? 'count' : 'stopping']++;
        places.set(placeID, place);
      }
      return [...places.values()];
    },
    /** Takes back what is shared with a friend, at one place or everywhere. They stay a friend. */
    stopSharing(friendID: string, placeID?: string) {
      dropPeople([friendID], placeID);
    },
    /** Remembers who a memory is for. `sync` does the sending. */
    share(memoryID: string, people: readonly string[]) {
      if (!accountID) return;
      const me = accountID;
      if (people.length === 0 && !friendsDb.getShare(db, me, memoryID)) return;
      writeAbout(me, memoryID, () => friendsDb.setSharePeople(db, me, memoryID, people));
      publish();
    },
    /** Turns backup on, which first brings back what is there already, or off, which removes it. */
    setBackup(on: boolean) {
      if (!accountID) return;
      toRestore = null;
      setSetting(db, 'backup', on ? { accountID, restoring: true } : null);
      publish();
    },
    /** Whether copies are on the server that can't be removed now, because the user is signed out. */
    leftOnServer: () => accountID === null && (knownBackup() !== null || friendsDb.anyShares(db)),
    /** Before everything on the phone is erased. Fails if the server can't be reached. */
    async removeAll() {
      const me = accountID;
      if (!me) return;
      await alone(async () => {
        await removeCopies();
        friendsDb.deleteShares(db, me);
        if (backupOn()) setSetting(db, 'backup', null);
        publish();
      });
    },

    /**
     * Fetches what is at a friend's place the user has reached. An automatic retry is `quiet`: a
     * place that failed says so until it succeeds, so the message doesn't come and go.
     */
    async load(id: string, at: Coordinate, quiet = false) {
      const place = friendsDb.getFriendPlace(db, id);
      const status = content.get(id)?.status;
      if (!place || status === 'loading') return;
      const before = content.get(id)?.memories ?? [];
      if (!(quiet && status === 'failed')) {
        content.set(id, { status: before.length > 0 ? 'ready' : 'loading', memories: before });
        deps.onPlaces();
      }
      // Asked for during a quiet retry, it now shows as loading and that retry finishes it.
      if (fetching.has(id)) return;
      fetching.add(id);
      try {
        const rows = await backend.openFriendPlace(place.ownerID, place.placeID, at);
        const from = { id: place.ownerID, username: place.ownerName };
        const memories = await inParallel(rows, DOWNLOADS, async (row): Promise<OpenMemory> => {
          const [mediaUri, thumbnailUri] = await inParallel(
            [row.media_path, row.thumbnail_path], 2, async (path) => path && backend.download(path),
          );
          return {
            id: row.id,
            placeID: id,
            kind: row.kind,
            capturedAt: row.captured_at,
            timeZoneID: row.time_zone,
            heading: row.heading,
            note: row.note && maskRude(row.note),
            doodle: row.doodle ? mapCaptions(row.doodle, maskRude) : null,
            mediaUri: mediaUri ?? null,
            thumbnailUri: thumbnailUri ?? null,
            from,
          };
        });
        content.set(id, { status: 'ready', memories });
      } catch (error) {
        if (__DEV__) console.warn('Could not open a friend’s place', error);
        if (before.length === 0) content.set(id, { status: 'failed', memories: [] });
      } finally {
        fetching.delete(id);
      }
      deps.onPlaces();
    },
    async hidePlace(id: string) {
      const place = friendsDb.getFriendPlace(db, id);
      if (!place) return;
      await backend.hideFriendPlace(place.ownerID, place.placeID);
      await refreshPlaces();
    },
    /** Reports a friend's memory and removes it from the map. */
    async report(memory: OpenMemory) {
      await backend.report(memory.id);
      const at = content.get(memory.placeID);
      if (at) content.set(memory.placeID, { ...at, memories: at.memories.filter((m) => m.id !== memory.id) });
      await refreshPlaces();
    },
  };

  /** Who the server was last told a memory is for. */
  function sentPeople(sent: string | null): string[] {
    // Phones restored by an earlier version have a plain word here until the next sync.
    return sent?.startsWith('[') ? (JSON.parse(sent) as [unknown, string[]])[1] : [];
  }

  /** Takes someone off what is shared, everywhere or at one place, and tells the server. */
  function dropPeople(ids: readonly string[], placeID?: string) {
    const me = accountID;
    if (!me) return;
    db.transaction(() => {
      for (const share of friendsDb.sharedPeople(db, me)) {
        const people = JSON.parse(share.people) as string[];
        if (people.some((p) => ids.includes(p)) && (!placeID || share.placeID === placeID)) {
          friendsDb.setSharePeople(db, me, share.memoryID, people.filter((p) => !ids.includes(p)));
        }
      }
    });
    publish();
    sync().catch(() => undefined);
  }
}
