import { friendPlaceID, type FriendPin } from '@/core/friends';
import type { Coordinate } from '@/core/types';

import type { Db } from './types';

/** A place a friend shared, as last heard from the server. Its content is never stored here. */
export type FriendPlace = Coordinate & {
  id: string;
  ownerID: string;
  ownerName: string;
  placeID: string;
  name: string | null;
  memoryCount: number;
  /** When it first opened for the user. */
  openedAt: number | null;
};

export const friendPlaces = (db: Db) => db.all<FriendPlace>('SELECT * FROM friendPlace');

export const getFriendPlace = (db: Db, id: string) =>
  db.first<FriendPlace>('SELECT * FROM friendPlace WHERE id = ?', [id]);

/** Replaces what is known, remembering which places were opened before. Writes nothing if that is the same. */
export function setFriendPins(db: Db, pins: readonly FriendPin[]): void {
  const known = friendPlaces(db);
  const same = known.length === pins.length && known.every((p, i) => {
    const pin = pins[i]!;
    return p.ownerID === pin.owner.id && p.ownerName === pin.owner.username && p.placeID === pin.placeID &&
      p.latitude === pin.latitude && p.longitude === pin.longitude && p.name === pin.name &&
      p.memoryCount === pin.memoryCount;
  });
  if (same) return;
  db.transaction(() => {
    const opened = new Map(known.map((p) => [p.id, p.openedAt]));
    db.run('DELETE FROM friendPlace');
    for (const pin of pins) {
      const id = friendPlaceID(pin.owner.id, pin.placeID);
      db.run(
        `INSERT INTO friendPlace (id, ownerID, ownerName, placeID, latitude, longitude, name, memoryCount, openedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id, pin.owner.id, pin.owner.username, pin.placeID, pin.latitude, pin.longitude,
          pin.name, pin.memoryCount, opened.get(id) ?? null,
        ],
      );
    }
  });
}

export function setFriendPlaceOpened(db: Db, id: string, at: number): void {
  db.run('UPDATE friendPlace SET openedAt = ? WHERE id = ?', [at, id]);
}

/** One of the user's memories that the server has, or will have once it has been sent. */
export type ShareRow = {
  memoryID: string;
  accountID: string;
  /** JSON list of friends' IDs. Empty for one that is only backed up. */
  people: string;
  /** What the server last received, to notice edits. Null before the first time. */
  sent: string | null;
  /** Why it can't be sent, if trying again won't help. */
  problem: 'tooLarge' | 'unsupported' | 'noRoom' | null;
};

export const sharesOf = (db: Db, accountID: string) =>
  db.all<ShareRow>('SELECT * FROM share WHERE accountID = ?', [accountID]);

/**
 * Who each shared memory is for and where it is now; null if it has been deleted. Leaves out the ones
 * that are only backed up: with backup on, that is nearly every memory.
 */
export const sharedPeople = (db: Db, accountID: string) =>
  db.all<Pick<ShareRow, 'memoryID' | 'people'> & { placeID: string | null }>(
    `SELECT share.memoryID, share.people, memory.placeID FROM share LEFT JOIN memory ON memory.id = share.memoryID
     WHERE share.accountID = ? AND share.people != '[]'`,
    [accountID],
  );

/** Only those that name this friend, now or as last sent: a backup has a row for every memory. */
export const placedSharesWith = (db: Db, accountID: string, friendID: string) =>
  db.all<ShareRow & { placeID: string | null }>(
    `SELECT share.*, memory.placeID FROM share LEFT JOIN memory ON memory.id = share.memoryID
     WHERE share.accountID = ? AND (instr(share.people, ?) OR instr(share.sent, ?))`,
    [accountID, friendID, friendID],
  );

export const getShare = (db: Db, accountID: string, memoryID: string) =>
  db.first<ShareRow>('SELECT * FROM share WHERE accountID = ? AND memoryID = ?', [accountID, memoryID]);

export function setSharePeople(db: Db, accountID: string, memoryID: string, people: readonly string[]): void {
  db.run(
    `INSERT INTO share (memoryID, accountID, people) VALUES (?, ?, ?)
     ON CONFLICT(memoryID, accountID) DO UPDATE SET people = excluded.people`,
    [memoryID, accountID, JSON.stringify(people)],
  );
}

export function setShareSent(db: Db, accountID: string, memoryID: string, sent: string): void {
  db.run('UPDATE share SET sent = ? WHERE accountID = ? AND memoryID = ?', [sent, accountID, memoryID]);
}

export function setShareProblem(
  db: Db, accountID: string, memoryID: string, problem: ShareRow['problem'],
): void {
  db.run('UPDATE share SET problem = ? WHERE accountID = ? AND memoryID = ?', [problem, accountID, memoryID]);
}

/** Lets those that didn't fit be tried again. */
export function forgetNoRoom(db: Db, accountID: string): void {
  db.run(`UPDATE share SET problem = NULL WHERE accountID = ? AND problem = 'noRoom'`, [accountID]);
}

/** Whether any account has, or may have, something on the server. */
export const anyShares = (db: Db) => db.first('SELECT 1 FROM share LIMIT 1') !== null;

export function deleteShare(db: Db, accountID: string, memoryID: string): void {
  db.run('DELETE FROM share WHERE accountID = ? AND memoryID = ?', [accountID, memoryID]);
}

export function deleteShares(db: Db, accountID: string): void {
  db.run('DELETE FROM share WHERE accountID = ?', [accountID]);
}
