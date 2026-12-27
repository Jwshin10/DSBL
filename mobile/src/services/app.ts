import { AppState } from 'react-native';

import { inIgnoredArea } from '@/core/scan';
import { tuning } from '@/core/tuning';
import type { Coordinate, FoundAsset, IgnoredArea } from '@/core/types';
import * as areas from '@/db/areas';
import * as decisions from '@/db/decisions';
import { openAppDatabase } from '@/db/open';
import { getSetting, setSetting, type Settings } from '@/db/settings';

import { createArrivals } from './arrivals';
import { localNotifier, regionMonitor } from './native/arrivals';
import { appleGeocoder } from './native/geocoder';
import { location } from './native/location';
import { mediaFiles } from './native/media';
import { photoLibrary } from './native/photos';
import { makeID, systemClock } from './native/system';
import { saveMemory, type SaveInput, type SaveResult } from './saveMemory';
import { createScanner } from './scanner';
import { createSignal } from './signal';
import { createUnlockGate } from './unlockGate';
import { deleteEverything, fillPlaceNames, removeStrayFiles } from './upkeep';

/** The real app: everything above wired to the phone. Also loaded by background tasks. */
const db = openAppDatabase();

export const clock = systemClock;
export const photos = photoLibrary;
export const geocoder = appleGeocoder;

export const gate = createUnlockGate({ db, clock, media: mediaFiles, makeID });
export const arrivals = createArrivals({
  db, clock, monitor: regionMonitor, notifier: localNotifier, position: location.position,
});

/** Suggestions, settings or ignored areas changed. */
export const dataChanged = createSignal();
let version = 0;
dataChanged.subscribe(() => void version++);
/** Grows with every change, so screens know when to read again. */
export const dataVersion = () => version;

export const scanner = createScanner({ db, photos, clock, onFound: dataChanged.emit });

location.onFix(gate.onFix);
location.subscribe(() => {
  const { fake, precise } = location.getSnapshot();
  gate.setPrecise(fake !== null || precise);
});

export const settings = {
  get: <K extends keyof Settings>(key: K) => getSetting(db, key),
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSetting(db, key, value);
    dataChanged.emit();
  },
};

/** Failures here only delay arrival alerts, so they must not interrupt what the user is doing. */
export function refreshArrivals() {
  arrivals.refresh().catch((error: unknown) => {
    if (__DEV__) console.warn('Could not refresh geofences', error);
  });
}

/** Call after places were added, moved or removed. */
export function placesChanged() {
  gate.reload();
  dataChanged.emit();
  refreshArrivals();
}

export async function save(input: SaveInput, signal?: AbortSignal): Promise<SaveResult> {
  const result = await saveMemory(
    { db, media: mediaFiles, geocoder, clock, makeID }, input, signal,
  );
  placesChanged();
  return result;
}

export const suggestions = {
  /** Photos waiting for an answer. Ignored areas only hide them, so removing one brings them back. */
  pending(): FoundAsset[] {
    const here = areas.ignoredAreas(db);
    const from = getSetting(db, 'lookBackFrom') ?? 0;
    return decisions.pendingAssets(db, from).filter((a) => !inIgnoredArea(a, here));
  },
  /** Photos from before the period above, taken where the user is now. */
  old(at: Coordinate): FoundAsset[] {
    const before = getSetting(db, 'lookBackFrom');
    if (!before || !getSetting(db, 'oldPhotosHere')) return [];
    const here = areas.ignoredAreas(db);
    return decisions
      .pendingNear(db, at, tuning.unlockRadius, before)
      .filter((a) => !inIgnoredArea(a, here));
  },
  near: (from: number, to: number) => decisions.assetsBetween(db, from, to),
  skip(ids: readonly string[]) {
    decisions.decide(db, ids, 'skipped', clock.now());
    dataChanged.emit();
  },
  /** Skips those that haven't been answered. */
  skipRest(ids: readonly string[]) {
    this.skip(decisions.stillPending(db, ids));
  },
  /** Undoes a skip. */
  restore(ids: readonly string[]) {
    decisions.decide(db, ids, 'pending', clock.now());
    dataChanged.emit();
  },
  markSaved(id: string, kind: 'photo' | 'video') {
    decisions.decide(db, [id], 'saved', clock.now(), kind);
  },
};

export const ignored = {
  all: (): IgnoredArea[] => areas.ignoredAreas(db),
  add(area: Omit<IgnoredArea, 'id'>) {
    areas.addIgnoredArea(db, { ...area, id: makeID() });
    dataChanged.emit();
  },
  remove(id: string) {
    areas.removeIgnoredArea(db, id);
    dataChanged.emit();
  },
};

export const storageUsed = () => mediaFiles.totalBytes();

export async function eraseEverything() {
  await deleteEverything({
    db, media: mediaFiles, monitor: regionMonitor, notifier: localNotifier,
  });
  gate.reload();
  dataChanged.emit();
}

export async function fillNames() {
  if (await fillPlaceNames(db, geocoder)) gate.reload();
}

/** Once per launch, before anything can be saved. */
export function tidyUp() {
  removeStrayFiles(db, mediaFiles);
}

let foreground = false;

/** Everything that happens when the app opens or returns. */
export async function enterForeground() {
  if (foreground) return;
  foreground = true;
  gate.begin();
  await location.refresh();
  if (!foreground) return;
  await location.start();
  refreshArrivals();
  scan();
  fillNames().catch(() => undefined);
}

export function leaveForeground() {
  foreground = false;
  gate.end();
  location.stop();
}

let scansRunning = 0;
export const isScanning = () => scansRunning > 0;

export function scan() {
  scansRunning++;
  dataChanged.emit();
  scanner
    .run()
    .catch((error: unknown) => {
      if (__DEV__) console.warn('Photo scan failed', error);
    })
    .finally(() => {
      scansRunning--;
      dataChanged.emit();
      void followLibrary();
    });
}

let following = false;

/** Scans again shortly after the library changes. Waits for access: listening would ask for it. */
async function followLibrary() {
  if (following) return;
  const access = await photos.access();
  if (following || (access !== 'full' && access !== 'limited')) return;
  following = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  photos.onChange(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (foreground) scan();
    }, 2000);
  });
}

export const isOnScreen = () => AppState.currentState !== 'background';
