import type { Region } from '@/core/geofences';
import type { RawAsset } from '@/core/scan';
import type { Coordinate } from '@/core/types';

/** Everything outside the app that its logic depends on, so tests can replace it. */

export type Clock = { now(): number; timeZone(): string };
export type MakeID = () => string;

export type PhotoAccess = 'undetermined' | 'full' | 'limited' | 'denied';

export type LibraryAsset = RawAsset & {
  durationMs: number | null;
  pixelWidth: number | null;
  pixelHeight: number | null;
};

export type LibraryPage = {
  /** Only assets taken at or after this time. */
  capturedSince?: number;
  /** Only assets changed at or after this time. */
  modifiedSince?: number;
  offset: number;
  limit: number;
};

/** The user's photo library. There is deliberately no way to edit or delete through this. */
export interface PhotoLibrary {
  access(): Promise<PhotoAccess>;
  requestAccess(): Promise<PhotoAccess>;
  shareMore(): Promise<void>;
  page(query: LibraryPage): Promise<LibraryAsset[]>;
  location(assetID: string): Promise<Coordinate | null>;
  capturedAt(assetID: string): Promise<number | null>;
  exists(assetID: string): Promise<boolean>;
  /** A file for the original. Downloads it from iCloud if needed, which can take a while. */
  file(assetID: string): Promise<string>;
  /** Direction from the photo's own data, only if measured from true north. */
  heading(assetID: string): Promise<number | null>;
  /** Saves a capture to Photos, asking for write-only access if needed. Null if refused. */
  add(uri: string): Promise<string | null>;
  onChange(listener: () => void): () => void;
}

export type MediaSource = {
  kind: 'photo' | 'video';
  uri: string;
  /** The app made this file, so it can be removed once the memory is saved. */
  temporary?: boolean;
};

export type StoredMedia = { mediaFilename: string; thumbnailFilename: string | null };

export interface MediaFiles {
  /** Copies media into the app. Leaves nothing behind if it fails. */
  store(source: MediaSource): Promise<StoredMedia>;
  /** Removes a temporary file that is no longer needed. */
  discard(source: MediaSource): void;
  /** Moves in a file that was made by `store` before, unchanged. Returns its new name. */
  adopt(uri: string): Promise<string>;
  uri(filename: string): string;
  remove(filenames: readonly string[]): void;
  list(): string[];
  totalBytes(): number;
  removeAll(): void;
}

export type AreaDescription = { name: string | null; timeZoneID: string | null };

export interface Geocoder {
  /** Null when it can't be asked, such as offline. Somewhere without an address has no name. Never throws. */
  describe(at: Coordinate): Promise<AreaDescription | null>;
  search(text: string): Promise<(Coordinate & { label: string })[]>;
}

export interface RegionMonitor {
  /** False in Expo Go, which can't monitor areas. */
  supported: boolean;
  hasPermission(): Promise<boolean>;
  start(regions: Region[]): Promise<void>;
  stop(): Promise<void>;
}

export interface Notifier {
  arrival(place: { id: string; name: string | null }): Promise<void>;
  cancelAll(): Promise<void>;
}

export class StorageFullError extends Error {
  constructor() {
    super('Not enough storage');
    this.name = 'StorageFullError';
  }
}

export class CancelledError extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'CancelledError';
  }
}

export function throwIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new CancelledError();
}

/** Rejects as soon as the signal aborts. The work itself may finish later; ignore its result. */
export function orCancelled<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return work;
  throwIfCancelled(signal);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new CancelledError());
    signal.addEventListener('abort', onAbort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

export function withTimeout<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
