import { friendPlaceID, type FriendPin, type Person } from '@/core/friends';
import type { Coordinate, MemoryKind } from '@/core/types';
import * as friendsDb from '@/db/friends';
import { getMemory, type MemoryRow } from '@/db/memories';
import { getPlace } from '@/db/places';
import { getSetting, setSetting } from '@/db/settings';
import type { Db } from '@/db/types';

import type { MediaFiles } from './ports';
import { createSignal } from './signal';
import type { FriendContent, OpenMemory } from './unlockGate';

export type Overview = {
  username: string | null;
  friends: Person[];
  /** People who asked the user. */
  incoming: Person[];
  /** People the user asked. */
  outgoing: Person[];
  blocked: Person[];
};
export type RequestResult = 'sent' | 'accepted' | 'already' | 'not_found' | 'self' | 'too_many';
export type SendCodeResult = 'sent' | 'tooMany' | 'invalid';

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
};
export type FriendMemory = Omit<SharedMemory, 'place_id' | 'place_name' | 'latitude' | 'longitude'>;

export class TooLargeError extends Error {
  constructor() {
    super('File is too large to share');
    this.name = 'TooLargeError';
  }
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
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;

  overview(): Promise<Overview>;
  setUsername(name: string): Promise<'ok' | 'taken' | 'invalid'>;
  requestFriend(username: string): Promise<RequestResult>;
  answerFriend(id: string, accept: boolean): Promise<void>;
  removeFriend(id: string): Promise<void>;
  block(id: string): Promise<void>;
  unblock(id: string): Promise<void>;
  nearby(at: Coordinate): Promise<Person[]>;
  stopNearby(): Promise<void>;

  /** Succeeds if the file is there already. Throws TooLargeError if it never can be. */
  upload(path: string, uri: string): Promise<void>;
  share(memory: SharedMemory, people: string[]): Promise<void>;
  /** Stops sharing one memory, or all of them, and removes the files. */
  unshare(memoryID?: string): Promise<void>;
  friendPlaces(): Promise<FriendPin[]>;
  openFriendPlace(ownerID: string, placeID: string, at: Coordinate): Promise<FriendMemory[]>;
  hideFriendPlace(ownerID: string, placeID: string): Promise<void>;
  report(memoryID: string): Promise<void>;
  /** A local file for something at a place that was just opened. */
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
};

export type Friends = ReturnType<typeof createFriends>;

/**
 * Accounts, friends and sharing. Only memories the user chose to share leave the phone. The list
 * of what is shared lives in the database, so sharing catches up after being offline, and
 * follows later edits and deletions.
 */
export function createFriends(deps: {
  db: Db;
  backend: Backend;
  media: Pick<MediaFiles, 'uri'>;
  /** Friends' places changed, or their content arrived. */
  onPlaces: () => void;
}) {
  const { db, backend } = deps;
  const changed = createSignal();
  const content = new Map<string, { status: 'loading' | 'ready' | 'failed'; memories: OpenMemory[] }>();
  // Known before the server answers, so friends are there when the app opens offline.
  let accountID = getSetting(db, 'friends')?.accountID ?? null;
  let snapshot = build();

  function build(): FriendsState {
    const known = getSetting(db, 'friends');
    const shares = accountID ? friendsDb.sharesOf(db, accountID) : [];
    return {
      configured: backend.configured,
      accountID,
      overview: known && known.accountID === accountID ? known : null,
      waiting: shares.filter((s) => !s.problem && s.sent !== wanted(s)?.key).length,
      tooLarge: shares.filter((s) => s.problem === 'tooLarge').length,
    };
  }
  function publish() {
    snapshot = build();
    changed.emit();
  }

  /** What the server should have for a share; null if the memory or everyone it's for is gone. */
  function wanted(share: friendsDb.ShareRow) {
    const people = JSON.parse(share.people) as string[];
    const row = getMemory(db, share.memoryID);
    const place = row && getPlace(db, row.placeID);
    if (!row || !place || people.length === 0) return null;
    const memory: SharedMemory = {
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
    };
    return { row, memory, people, key: JSON.stringify([memory, people]) };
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

  /** Brings the server up to date with what is shared. Rejects if anything is left to do; safe to repeat. */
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
    if (!me) return;
    let failure: unknown = null;
    for (const { memoryID } of friendsDb.sharesOf(db, me)) {
      if (accountID !== me) return;
      try {
        await sendOne(me, memoryID);
      } catch (error) {
        // One that can't be sent mustn't hold up the others.
        failure = error;
      }
      publish();
    }
    if (failure) throw failure;
  }

  async function sendOne(me: string, memoryID: string) {
    const share = friendsDb.getShare(db, me, memoryID);
    if (!share) return;
    const want = wanted(share);
    if (!want) {
      await backend.unshare(memoryID);
      // Unless someone was chosen again in the meantime. Then everything has to be sent again.
      const now = friendsDb.getShare(db, me, memoryID);
      friendsDb.deleteShare(db, me, memoryID);
      if (now && wanted(now)) {
        friendsDb.setSharePeople(db, me, memoryID, JSON.parse(now.people) as string[]);
        again = true;
      }
      return;
    }
    if (share.problem || share.sent === want.key) return;
    try {
      for (const field of ['mediaFilename', 'thumbnailFilename'] as const) {
        const path = pathFor(want.row, field);
        if (path && share.sent === null) await backend.upload(path, deps.media.uri(want.row[field]!));
      }
      await backend.share(want.memory, want.people);
      friendsDb.setShareSent(db, me, memoryID, want.key);
    } catch (error) {
      if (!(error instanceof TooLargeError)) throw error;
      friendsDb.setShareProblem(db, me, memoryID, 'tooLarge');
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
    const overview = await backend.overview();
    if (accountID !== me) return;
    setSetting(db, 'friends', { ...overview, accountID: me });
    publish();
  }

  async function refreshPlaces() {
    const me = accountID;
    if (!me || !snapshot.overview?.username) return;
    const pins = await backend.friendPlaces();
    if (accountID === me) setPins(pins);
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
    async refresh() {
      if (!backend.configured) return;
      const account = await backend.account();
      if (account !== accountID) {
        if (!account) return forget();
        accountID = account;
        publish();
      }
      if (!accountID) return;
      await refreshOverview();
      await Promise.all([refreshPlaces(), sync()]);
    },

    sendCode: backend.sendCode,
    async verifyCode(email: string, code: string): Promise<boolean> {
      const account = await backend.verifyCode(email, code);
      if (!account) return false;
      accountID = account;
      publish();
      await refreshOverview();
      await refreshPlaces();
      return true;
    },
    setUsername: (name: string) => change(() => backend.setUsername(name)),
    async signOut() {
      await backend.signOut();
      forget();
    },
    async deleteAccount() {
      const me = accountID;
      if (!me) return;
      await backend.unshare();
      // Already true, even if the next step fails.
      friendsDb.deleteShares(db, me);
      publish();
      await backend.deleteAccount();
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
      dropPerson(id);
      await refreshPlaces();
    },
    async block(id: string) {
      await change(() => backend.block(id));
      dropPerson(id);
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
    /** Remembers who a memory is for. `sync` does the sending. */
    share(memoryID: string, people: readonly string[]) {
      if (!accountID) return;
      if (people.length === 0 && !friendsDb.getShare(db, accountID, memoryID)) return;
      friendsDb.setSharePeople(db, accountID, memoryID, people);
      publish();
    },
    /** Before everything on the phone is erased. Fails if the server can't be reached. */
    async unshareAll() {
      if (!accountID) return;
      await backend.unshare();
      friendsDb.deleteShares(db, accountID);
    },

    /** Fetches what is at a friend's place the user has reached. */
    async load(id: string, at: Coordinate) {
      const place = friendsDb.getFriendPlace(db, id);
      if (!place || content.get(id)?.status === 'loading') return;
      const before = content.get(id)?.memories ?? [];
      content.set(id, { status: before.length > 0 ? 'ready' : 'loading', memories: before });
      deps.onPlaces();
      try {
        const rows = await backend.openFriendPlace(place.ownerID, place.placeID, at);
        const from = { id: place.ownerID, username: place.ownerName };
        const memories: OpenMemory[] = [];
        for (const row of rows) {
          memories.push({
            id: row.id,
            placeID: id,
            kind: row.kind,
            capturedAt: row.captured_at,
            timeZoneID: row.time_zone,
            heading: row.heading,
            note: row.note,
            mediaUri: row.media_path && (await backend.download(row.media_path)),
            thumbnailUri: row.thumbnail_path && (await backend.download(row.thumbnail_path)),
            from,
          });
        }
        content.set(id, { status: 'ready', memories });
      } catch (error) {
        if (__DEV__) console.warn('Could not open a friend’s place', error);
        if (before.length === 0) content.set(id, { status: 'failed', memories: [] });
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

  /** The server has already stopped sharing with them. */
  function dropPerson(id: string) {
    if (!accountID) return;
    for (const share of friendsDb.sharesOf(db, accountID)) {
      const people = JSON.parse(share.people) as string[];
      if (people.includes(id)) {
        friendsDb.setSharePeople(db, accountID, share.memoryID, people.filter((p) => p !== id));
      }
    }
    publish();
    sync().catch(() => undefined);
  }
}
