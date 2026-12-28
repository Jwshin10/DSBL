import type { Find, Friend, MapFilter, Person } from '@/core/friends';
import type { Presence } from '@/core/geofences';
import type { Coordinate } from '@/core/types';

import type { Db } from './types';

/** `auto` follows the phone. */
export type AppearanceMode = 'auto' | 'light' | 'dark';

export type Settings = {
  onboarded: boolean;
  /** Oldest capture date to suggest; null until the user has chosen. */
  lookBackFrom: number | null;
  /** Time of the last scan that finished. */
  lastScanAt: number | null;
  saveCapturesToPhotos: boolean;
  /** Use the gallery instead of the camera view. */
  preferGallery: boolean;
  appearance: AppearanceMode;
  /** Whose memories the map shows. */
  mapFilter: MapFilter;
  /** Show locked places out of sight as glows over rough areas, not as pins on their exact spots. */
  glowFar: boolean;
  /** The account and its friends as last heard from the server, for when it can't be reached. */
  friends: { accountID: string; username: string | null; avatar?: string | null; about?: string | null; friends: Friend[]; incoming: Person[]; outgoing: Person[]; blocked: Person[]; backup: number } | null;
  /** Friends who got to what the user left them, as last heard from the server. */
  finds: { accountID: string; list: Find[] } | null;
  /** The finds the user has been told about: see `findKey`. */
  seenFinds: string[];
  /** The account every memory is copied to; null while backup is off. */
  backup: { accountID: string; /** Until everything already on the server is on the phone. */ restoring: boolean } | null;
  arrivalAlerts: boolean;
  /** Whether "Tell me when I'm back" has been offered. */
  arrivalOffered: boolean;
  /** Times of recent arrival notifications. */
  arrivalsSentAt: number[];
  /** What was last sent to iOS to monitor, and which side of each area the user was on. */
  geofences: { registeredAt: number; presence: Record<string, Presence> };
  /** Where recent moments were skipped, to know when to offer an ignored area. */
  skippedAt: Coordinate[];
};

export const defaultSettings: Settings = {
  onboarded: false,
  lookBackFrom: null,
  lastScanAt: null,
  saveCapturesToPhotos: true,
  preferGallery: false,
  appearance: 'auto',
  mapFilter: 'all',
  glowFar: false,
  friends: null,
  finds: null,
  seenFinds: [],
  backup: null,
  arrivalAlerts: false,
  arrivalOffered: false,
  arrivalsSentAt: [],
  geofences: { registeredAt: 0, presence: {} },
  skippedAt: [],
};

export function getSetting<K extends keyof Settings>(db: Db, key: K): Settings[K] {
  const row = db.first<{ value: string }>('SELECT value FROM setting WHERE key = ?', [key]);
  return row ? (JSON.parse(row.value) as Settings[K]) : defaultSettings[key];
}

export function setSetting<K extends keyof Settings>(db: Db, key: K, value: Settings[K]): void {
  db.run(
    'INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, JSON.stringify(value)],
  );
}
