import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type MapView from 'react-native-maps';
import type { Region } from 'react-native-maps';
import { useEvent, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { areaFor, FINEST_AREA } from '@/core/glows';
import { fitOf, followed, measuredFrame, pointsPerMetre, type MapFit, type MapFrame } from '@/core/mapFrame';

export type LiveMapState = {
  /** Where the map is right now. Null until it has been measured. */
  frame: SharedValue<MapFrame | null>;
  /** From 0 to 1. Icons hide while they can't follow the map exactly. */
  shown: SharedValue<number>;
};

/** Longest a move made by the app is waited for. The map doesn't always say when it's done. */
const MOVED_BY_THEN = 1500;
const TRIES = 5;

/**
 * Follows a map closely enough to draw on top of it. The map's own markers change size and slide
 * while zooming, so icons are drawn over the map instead, by `MapIcons`. For maps that can't be
 * turned or tilted.
 */
export function useLiveMap() {
  const map = useRef<MapView>(null);
  const frame = useSharedValue<MapFrame | null>(null);
  const fit = useSharedValue<MapFit | null>(null);
  const shown = useSharedValue(0);
  const heard = useSharedValue(0);
  /** Size of the areas glows stand for, once the map is at rest (metres). */
  const [area, setArea] = useState(FINEST_AREA);

  const turn = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The app is moving the map, and the map says nothing until it's there. */
  const moving = useRef(false);
  const last = useRef<Region | null>(null);
  const heardBefore = useRef(0);
  /** Whether icons can keep up while the user moves the map. */
  const follows = useRef(false);

  // On the UI thread, so icons stay in place under the user's fingers.
  const onRegionChange = useEvent<{ region: Region }>(
    ({ region }) => {
      'worklet';
      heard.set(heard.get() + 1);
      const known = fit.get();
      if (known && region.longitudeDelta > 0) frame.set(followed(region, known));
    },
    ['onRegionChange'],
    // Reanimated takes it off the map's props, so the map never calls it itself.
  ) as unknown as (region: Region) => void;

  const hide = useCallback(() => shown.set(withTiming(0, { duration: 120 })), [shown]);

  /** Measures where the map came to rest, and shows the icons there. */
  const settle = useCallback(
    async (region?: Region) => {
      const mine = ++turn.current;
      for (let i = 0; i < TRIES; i++) {
        const measured = await measure(map.current, region);
        if (mine !== turn.current) return;
        if (measured) {
          if (region) fit.set(fitOf(measured.frame, region));
          frame.set(measured.frame);
          shown.set(withTiming(1, { duration: 200 }));
          setArea(areaFor(pointsPerMetre(measured.frame, measured.latitude)));
          return;
        }
        await new Promise((done) => setTimeout(done, 300));
        if (mine !== turn.current) return;
      }
    },
    [fit, frame, shown],
  );

  const onRegionChangeStart = useCallback(() => {
    turn.current++;
    heardBefore.current = heard.get();
    if (moving.current || !follows.current) hide();
  }, [heard, hide]);

  const onRegionChangeComplete = useCallback(
    (region: Region) => {
      const before = last.current;
      last.current = region;
      if (!moving.current && before && differs(before, region)) {
        follows.current = heard.get() !== heardBefore.current;
      } else if (!before) {
        follows.current = true;
      }
      moving.current = false;
      clearTimeout(timer.current);
      void settle(region);
    },
    [heard, settle],
  );

  /** Moves the map. Use this and not the map itself, so the icons know. */
  const moveTo = useCallback(
    (region: Region) => {
      if (!map.current) return;
      turn.current++;
      moving.current = true;
      hide();
      map.current.animateToRegion(region);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        moving.current = false;
        void settle();
      }, MOVED_BY_THEN);
    },
    [hide, settle],
  );

  useEffect(
    () => () => {
      turn.current++;
      clearTimeout(timer.current);
    },
    [],
  );

  const onReady = useCallback(() => {
    if (!moving.current) void settle();
  }, [settle]);

  const state = useMemo<LiveMapState>(() => ({ frame, shown }), [frame, shown]);
  return {
    map, state, area, moveTo,
    /** For the map. Anything else that listens for it coming to rest must call this one, too. */
    events: { onRegionChange, onRegionChangeStart, onRegionChangeComplete, onMapReady: onReady, onLayout: onReady },
  };
}

function differs(a: Region, b: Region): boolean {
  const much = a.longitudeDelta * 0.05;
  return (
    Math.abs(a.longitudeDelta - b.longitudeDelta) > much ||
    Math.abs(a.latitude - b.latitude) > much ||
    Math.abs(a.longitude - b.longitude) > much
  );
}

async function measure(
  map: MapView | null, region?: Region,
): Promise<{ frame: MapFrame; latitude: number } | null> {
  if (!map) return null;
  try {
    const at = region ?? (await around(map));
    // To the east, or west where that would cross the 180° meridian: the map may then answer for
    // the other side of the world, and the icons would never show.
    const quarter = at.longitudeDelta / 4;
    const degrees = at.longitude + quarter > 180 ? -quarter : quarter;
    const [point, beside] = await Promise.all([
      map.pointForCoordinate({ latitude: at.latitude, longitude: at.longitude }),
      map.pointForCoordinate({ latitude: at.latitude, longitude: at.longitude + degrees }),
    ]);
    const frame = measuredFrame(at, point, degrees, beside);
    return frame && { frame, latitude: at.latitude };
  } catch {
    // It isn't ready yet, or gone already.
    return null;
  }
}

/** Roughly what the map shows. */
async function around(map: MapView): Promise<Region> {
  const { northEast, southWest } = await map.getMapBoundaries();
  const longitudeDelta = (northEast.longitude - southWest.longitude + 360) % 360;
  return {
    latitude: (northEast.latitude + southWest.latitude) / 2,
    longitude: ((southWest.longitude + longitudeDelta / 2 + 540) % 360) - 180,
    latitudeDelta: northEast.latitude - southWest.latitude,
    longitudeDelta,
  };
}
