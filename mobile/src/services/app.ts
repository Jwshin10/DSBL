import { AppState } from 'react-native';

import type { Direction } from '@/core/aim';
import type { Coordinate, IgnoredArea } from '@/core/types';
import * as areas from '@/db/areas';
import * as decisions from '@/db/decisions';
import { openAppDatabase } from '@/db/open';
import { getSetting, setSetting, type AppearanceMode, type Settings } from '@/db/settings';
import { getSpots, keepSpots } from '@/db/spots';

import { createArrivals } from './arrivals';
import { atMostEvery } from './atMostEvery';
import { createFriends } from './friends';
import { applyAppearance } from './native/appearance';
import { localNotifier, regionMonitor } from './native/arrivals';
import { supabaseBackend } from './native/backend';
import { appleGeocoder } from './native/geocoder';
import { location } from './native/location';
import { mediaFiles } from './native/media';
import { photoLibrary } from './native/photos';
import { clearPreviews, tidyPreviews } from './native/previews';
import { makeID, systemClock } from './native/system';
import { oneAtATime } from './oneAtATime';
import { createPending } from './pending';
import { createRetrier, waitingForSignal } from './retry';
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

export const friends = createFriends({
  db, clock, backend: supabaseBackend, media: mediaFiles,
  onPlaces: () => gate.reload(),
  onRestored: () => {
    gate.reload();
    dataChanged.emit();
    refreshArrivals();
  },
});
export const gate = createUnlockGate({
  db, clock, media: mediaFiles, makeID, friendContent: friends.friendContent,
});
export const arrivals = createArrivals({
  db, clock, monitor: regionMonitor, notifier: localNotifier, position: location.position,
});

/** Suggestions, settings or ignored areas changed. */
export const dataChanged = createSignal();
let version = 0;
dataChanged.subscribe(() => void version++);
/** Grows with every change, so screens know when to read again. */
export const dataVersion = () => version;

// A long scan finds more every moment, and each time screens sort through everything waiting again.
// The end of a scan is told at once, by `scan`.
export const scanner = createScanner({ db, photos, clock, onFound: atMostEvery(2000, dataChanged.emit) });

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

const showAppearance = () => applyAppearance(settings.get('appearance'));
// Before the first screen is drawn, so the app doesn't start in the other mode.
showAppearance();

export function setAppearance(mode: AppearanceMode) {
  settings.set('appearance', mode);
  showAppearance();
}

/**
 * Failures here only delay arrival alerts, so they must not interrupt what the user is doing.
 * One at a time, as saving a batch asks after every item.
 */
export const refreshArrivals = oneAtATime(() =>
  arrivals.refresh().catch((error: unknown) => {
    if (__DEV__) console.warn('Could not refresh geofences', error);
  }),
);

/** Fetches what friends left at a place that is open. */
export function loadFriendPlace(id: string) {
  void fetchFriendPlace(id);
}
async function fetchFriendPlace(id: string, quiet = false) {
  const { fix } = gate.getSnapshot();
  if (fix && gate.isOpen(id)) await friends.load(id, fix, quiet);
}
gate.onFriendOpened(loadFriendPlace);

const failedPlaces = () => gate.getSnapshot().places.filter((p) => p.friend && p.fetched === 'failed');
/** What had no signal is tried again while the app is open. */
const retrier = createRetrier({
  pending: () => friends.isBehind() || waitingForSignal(friends.getSnapshot(), failedPlaces().length),
  attempt: () => Promise.all([
    friends.isBehind() ? fetchFriends() : friends.retry(),
    ...failedPlaces().map((p) => fetchFriendPlace(p.id, true)),
  ]),
});

/** Without a connection, this is left to `retrier`. */
function syncShares() {
  friends.sync().catch((error: unknown) => {
    if (__DEV__) console.warn('Could not share yet', error);
  });
}

async function fetchFriends() {
  await friends.refresh();
  for (const p of gate.getSnapshot().places) if (p.friend && p.open) loadFriendPlace(p.id);
}
function refreshFriends() {
  fetchFriends().catch((error: unknown) => {
    if (__DEV__) console.warn('Could not reach the server', error);
  });
}

/** Call after places or memories were added, changed, moved or removed. */
export function placesChanged() {
  gate.reload();
  dataChanged.emit();
  refreshArrivals();
  syncShares();
}

/** Moves memories to another spot. If that makes a place without a name, it is looked up. */
export function moveMemories(ids: readonly string[], to: { at: Coordinate; name: string | null }) {
  gate.moveMemories(ids, to.at, to.name);
  placesChanged();
  fillNames().catch(() => undefined);
}

/** Lets these friends open a memory where it happened, and nobody else. */
export function shareMemory(memoryID: string, people: readonly string[]) {
  friends.share(memoryID, people);
  syncShares();
}

/** Copies every memory to the server from now on, or stops and removes the copies. */
export function setBackup(on: boolean) {
  friends.setBackup(on);
  friends.sync().then(friends.refreshOverview).catch((error: unknown) => {
    if (__DEV__) console.warn('Backup is not finished yet', error);
  });
}

export async function save(input: SaveInput, signal?: AbortSignal): Promise<SaveResult> {
  const result = await saveMemory(
    { db, media: mediaFiles, geocoder, clock, makeID }, input, signal,
  );
  placesChanged();
  return result;
}

export const suggestions = {
  pending: createPending(db),
  near: (from: number, to: number) => decisions.assetsBetween(db, from, to),
  skip(ids: readonly string[]) {
    db.transaction(() => decisions.decide(db, ids, 'skipped', clock.now()));
    dataChanged.emit();
  },
  /** Undoes a skip. */
  restore(ids: readonly string[]) {
    db.transaction(() => decisions.decide(db, ids, 'pending', clock.now()));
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

/** Where memories were in the camera view. */
export const cardSpots = {
  get: (memoryIDs: readonly string[]) => getSpots(db, memoryIDs),
  keep: (spots: ReadonlyMap<string, Direction>) => keepSpots(db, spots),
};

export const storageUsed = () => mediaFiles.totalBytes();

/** Fails, erasing nothing, if the user is signed in and the server can't be reached. */
export async function eraseEverything() {
  await friends.removeAll();
  if (friends.getSnapshot().accountID) await friends.signOut();
  await deleteEverything({
    db, media: mediaFiles, monitor: regionMonitor, notifier: localNotifier,
  });
  clearPreviews();
  showAppearance();
  gate.reload();
  dataChanged.emit();
}

export async function fillNames() {
  if (!(await fillPlaceNames(db, geocoder))) return;
  gate.reload();
  syncShares();
}

/** Once per launch, before anything can be saved. */
export function tidyUp() {
  removeStrayFiles(db, mediaFiles);
  supabaseBackend.clearDownloads();
  tidyPreviews();
}

let foreground = false;

/** Everything that happens when the app opens or returns. */
export async function enterForeground() {
  if (foreground) return;
  foreground = true;
  // If iOS started the app in the background, there was no window to apply it to yet.
  showAppearance();
  gate.begin();
  await location.refresh();
  if (!foreground) return;
  await location.start();
  refreshArrivals();
  scan();
  refreshFriends();
  // Not if the app was left while the location was starting.
  if (foreground) retrier.start();
  fillNames().catch(() => undefined);
}

export function leaveForeground() {
  foreground = false;
  retrier.stop();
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
