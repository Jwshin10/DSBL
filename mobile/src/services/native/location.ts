import * as Location from 'expo-location';

import { distance } from '@/core/geo';
import { tuning } from '@/core/tuning';
import type { Coordinate, Fix } from '@/core/types';

import { createSignal } from '../signal';
import { developerTools } from './system';

export type LocationState = {
  permission: 'undetermined' | 'granted' | 'denied';
  /** False when the user only shares an approximate location. */
  precise: boolean;
  background: boolean;
  /** Location Services switched on for the whole phone. */
  servicesOn: boolean;
  /** Set by the developer screen. */
  fake: (Coordinate & { accuracy: number }) | null;
};

let state: LocationState = {
  permission: 'undetermined', precise: true, background: false, servicesOn: true, fake: null,
};
let lastFix: Fix | null = null;
let watch: Location.LocationSubscription | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let session = 0;
let polling = false;

const changed = createSignal();
const fixes = createSignal<Fix>();

function update(patch: Partial<LocationState>) {
  const keys = Object.keys(patch) as (keyof LocationState)[];
  if (keys.every((key) => patch[key] === state[key])) return;
  state = { ...state, ...patch };
  changed.emit();
}

function accept(fix: Fix) {
  if (lastFix && fix.timestamp < lastFix.timestamp) return;
  lastFix = fix;
  fixes.emit(fix);
}

function toFix({ coords, timestamp }: Location.LocationObject): Fix {
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    // iOS reports an invalid position as a negative accuracy.
    accuracy: coords.accuracy === null || coords.accuracy < 0 ? Infinity : coords.accuracy,
    timestamp,
  };
}

const toState = (p: Location.LocationPermissionResponse) =>
  ({
    permission: p.granted ? 'granted' : p.status === 'undetermined' ? 'undetermined' : 'denied',
    precise: p.ios?.accuracy !== 'reduced',
    background: p.ios?.scope === 'always',
  }) satisfies Partial<LocationState>;

export const location = {
  subscribe: changed.subscribe,
  onFix: fixes.subscribe,
  getSnapshot: () => state,
  usable: () => state.fake !== null || state.permission === 'granted',

  async refresh() {
    const [permission, servicesOn] = await Promise.all([
      Location.getForegroundPermissionsAsync(),
      Location.hasServicesEnabledAsync(),
    ]);
    update({ ...toState(permission), servicesOn });
  },

  async request() {
    update(toState(await Location.requestForegroundPermissionsAsync()));
  },

  async requestAlways(): Promise<boolean> {
    const p = await Location.requestBackgroundPermissionsAsync();
    update({ background: p.granted });
    return p.granted;
  },

  /** Streams fixes while the app is on screen. */
  async start() {
    location.stop();
    if (!location.usable()) return;
    const mine = ++session;
    timer = setInterval(() => void poll(), state.fake ? 1000 : 5000);
    if (state.fake) return void poll();
    const subscription = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 0 },
      (position) => {
        if (mine === session) accept(toFix(position));
      },
      () => undefined,
    );
    if (mine === session) watch = subscription;
    else subscription.remove();
  },

  stop() {
    session++;
    watch?.remove();
    watch = null;
    if (timer) clearInterval(timer);
    timer = null;
    lastFix = null;
  },

  /** The current fix if it is good enough to save a memory with. */
  currentFix(): Fix | null {
    const isFresh = lastFix && Date.now() - lastFix.timestamp < tuning.maxFixAge;
    const precise = state.fake !== null || state.precise;
    return isFresh && precise && lastFix!.accuracy <= tuning.usableAccuracy ? lastFix : null;
  },

  /** A rough position for choosing geofences. Also works in the background. */
  async position(): Promise<Coordinate | null> {
    if (state.fake) return state.fake;
    if (lastFix) return lastFix;
    try {
      const { granted } = await Location.getForegroundPermissionsAsync();
      if (!granted) return null;
      const position =
        (await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 500 })) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      return toFix(position);
    } catch {
      return null;
    }
  },

  /** Developer screen only. */
  setFake(fake: LocationState['fake']) {
    if (!developerTools) return;
    const moved = fake && state.fake ? distance(fake, state.fake) > 0 : true;
    if (moved) lastFix = null;
    update({ fake });
    void location.start();
  },
};

/** iOS can go quiet while the phone is still, so ask again when the last fix gets old. */
async function poll() {
  if (state.fake) return accept({ ...state.fake, timestamp: Date.now() });
  if (polling || (lastFix && Date.now() - lastFix.timestamp < 8000)) return;
  polling = true;
  const mine = session;
  try {
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
    if (mine === session) accept(toFix(position));
  } catch {
    // Keep waiting; the map shows that it is still looking.
  } finally {
    polling = false;
  }
}
