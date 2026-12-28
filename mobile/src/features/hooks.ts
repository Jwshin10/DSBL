import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';

import type { Coordinate } from '@/core/types';
import { dataChanged, dataVersion, friends, gate, geocoder, refreshArrivals } from '@/services/app';
import { location } from '@/services/native/location';

export const useGate = () => useSyncExternalStore(gate.subscribe, gate.getSnapshot);

/** How many memories the user has. Unlike `useGate`, it stays quiet while they only move about. */
export const useOwnMemoryCount = () =>
  useSyncExternalStore(gate.subscribe, () =>
    gate.getSnapshot().places.reduce((n, p) => n + (p.friend ? 0 : p.memoryCount), 0),
  );

export const useFriends = () => useSyncExternalStore(friends.subscribe, friends.getSnapshot);

export const useLocationState = () =>
  useSyncExternalStore(location.subscribe, location.getSnapshot);

/** Asks for the location if it never was, for screens that may be the first to need it. */
export function useAskForLocation() {
  useEffect(() => {
    if (location.getSnapshot().permission !== 'undetermined') return;
    void location.request().then(() => location.start()).then(refreshArrivals);
  }, []);
}

/** Reads suggestions, settings or ignored areas again whenever they change. */
export function useData<T>(read: () => T): T {
  const version = useSyncExternalStore(dataChanged.subscribe, dataVersion);
  // `read` only depends on stored data, which `version` stands for.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => read(), [version]);
}

/** The name of a spot, once known. Null while looking, offline, or without a coordinate. */
export function useAreaName(at: Coordinate | null): string | null {
  const [found, setFound] = useState<{ key: string; name: string | null } | null>(null);
  const key = at ? `${at.latitude},${at.longitude}` : '';
  useEffect(() => {
    if (!key) return;
    let current = true;
    const [latitude, longitude] = key.split(',').map(Number) as [number, number];
    geocoder.describe({ latitude, longitude }).then((area) => {
      if (current) setFound({ key, name: area?.name ?? null });
    });
    return () => {
      current = false;
    };
  }, [key]);
  return found?.key === key ? found.name : null;
}

export function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => subscription.remove();
  }, []);
  return active;
}

export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setOn);
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => subscription.remove();
  }, []);
  return on;
}
