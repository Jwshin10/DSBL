import type { Coordinate } from './types';

export type Person = {
  id: string;
  username: string;
  /** What they look like, see `avatar.ts`. Null until they choose; missing if the server doesn't say. */
  avatar?: string | null;
};

/** Only friends see each other's words. */
export type Friend = Person & {
  about?: string | null;
  /** When they became friends. */
  since?: number;
};

/** The longest text on a profile. The server checks the same limit: see supabase/profiles.sql. */
export const ABOUT_LIMIT = 160;

/** What the map shows. */
export type MapFilter = 'all' | 'mine' | 'friends' | 'none';
export const mapFilters: readonly MapFilter[] = ['all', 'mine', 'friends', 'none'];

export function isShown(filter: MapFilter, isFriends: boolean): boolean {
  return filter === 'all' || filter === (isFriends ? 'friends' : 'mine');
}

/** Tidies what was typed. People often start with an @. */
export const tidyUsername = (text: string) => text.trim().replace(/^@/, '').toLowerCase();

/** The server checks the same rule: see supabase/schema.sql. */
export const validUsername = (name: string) => /^[a-z0-9_]{3,20}$/.test(name);

/** A friend's place as the map may know it. Nothing about what is there. */
export type FriendPin = Coordinate & {
  owner: Person;
  placeID: string;
  name: string | null;
  memoryCount: number;
};

/** A friend has been where the user left something for them. Never says where the friend is now. */
export type Find = {
  friend: Person;
  /** The user's own place. */
  placeID: string;
  placeName: string | null;
  /** When they last found something there that they hadn't before. */
  foundAt: number;
};

/** Changes when they find something new at the same place, so that is told too. */
export const findKey = (find: Find) => `${find.friend.id}:${find.placeID}:${find.foundAt}`;

/** What the user hasn't been told yet, oldest first. */
export function unseenFinds(finds: readonly Find[], seen: readonly string[]): Find[] {
  const told = new Set(seen);
  return finds.filter((f) => !told.has(findKey(f))).sort((a, b) => a.foundAt - b.foundAt);
}

/** Who has found what is at one of the user's places. */
export const foundBy = (finds: readonly Find[], placeID: string): string[] =>
  finds.filter((f) => f.placeID === placeID).map((f) => f.friend.username).sort();

/** One ID for a friend's place, which can't clash with the user's own places. */
export const friendPlaceID = (ownerID: string, placeID: string) => `friend:${ownerID}:${placeID}`;
