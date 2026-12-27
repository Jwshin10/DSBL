import type { Presence } from '@/core/geofences';
import type { Coordinate } from '@/core/types';

import type { Db } from './types';

export type Settings = {
  onboarded: boolean;
  /** Oldest capture date to suggest; null until the user has chosen. */
  lookBackFrom: number | null;
  /** Offer photos older than `lookBackFrom` when the user is back where they were taken. */
  oldPhotosHere: boolean;
  /** Whether a finished scan covered the whole library, not only `lookBackFrom` onwards. */
  scannedAll: boolean;
  /** Places that look like home or work, where the user wants old photos anyway. */
  everydayKept: Coordinate[];
  /** Time of the last scan that finished. */
  lastScanAt: number | null;
  saveCapturesToPhotos: boolean;
  /** Use the gallery instead of the camera view. */
  preferGallery: boolean;
  /** Whether the map shows where memories are. */
  showPins: boolean;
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
  oldPhotosHere: true,
  scannedAll: false,
  everydayKept: [],
  lastScanAt: null,
  saveCapturesToPhotos: true,
  preferGallery: false,
  showPins: true,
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
