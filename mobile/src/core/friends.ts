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

/** One ID for a friend's place, which can't clash with the user's own places. */
export const friendPlaceID = (ownerID: string, placeID: string) => `friend:${ownerID}:${placeID}`;
