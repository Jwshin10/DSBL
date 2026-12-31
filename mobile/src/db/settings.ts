import type { Friend, MapFilter, Person } from '@/core/friends';
import type { Presence } from '@/core/geofences';
import type { Coordinate } from '@/core/types';

import type { Db } from './types';

/** `auto` follows the phone. */
export type AppearanceMode = 'auto' | 'light' | 'dark';

export type Settings = {
  onboarded: boolean;
  /** From the end of onboarding until the tutorial is finished or skipped. */
  tutorialDue: boolean;
  /** Oldest capture date to suggest; null until the user has chosen. */
  lookBackFrom: number | null;
  /** Time of the last scan that finished. */
  lastScanAt: number | null;
  /** How much of the library that scan could see. Null for scans from before this was kept. */
  scannedWith: 'full' | 'limited' | null;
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
  /** Where a sign-in code was sent and when, until it is used; null when none is awaited. */
  signInCode: { email: string; sentAt: number } | null;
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
  /** Places whose name the user typed, so correcting where one is keeps it. */
  namedPlaces: string[];
};

export const defaultSettings: Settings = {
  onboarded: false,
  tutorialDue: false,
  lookBackFrom: null,
  lastScanAt: null,
  scannedWith: null,
  saveCapturesToPhotos: true,
  preferGallery: false,
  appearance: 'auto',
  mapFilter: 'all',
  glowFar: false,
  friends: null,
  signInCode: null,
  backup: null,
  arrivalAlerts: false,
  arrivalOffered: false,
  arrivalsSentAt: [],
  geofences: { registeredAt: 0, presence: {} },
  skippedAt: [],
  namedPlaces: [],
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
