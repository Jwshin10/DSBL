import { useCallback, useRef, useState, type RefObject } from 'react';
import type MapView from 'react-native-maps';
import type { Region } from 'react-native-maps';
import { useSharedValue } from 'react-native-reanimated';

import { offset } from '@/core/geo';
import { areaFor, FINEST_AREA } from '@/core/glows';

/** Roughly, for before the map can be measured. */
const METRES_PER_DEGREE = 111_195;

/**
 * How large a metre is on the map, kept up to date while the user zooms, and the size of the
 * areas that glows stand for, which changes only once the map comes to rest.
 */
export function useMapScale(map: RefObject<MapView | null>, height: number, initialDelta: number) {
  const pointsPerMetre = useSharedValue(height / (initialDelta * METRES_PER_DEGREE));
  const [area, setArea] = useState(FINEST_AREA);
  const waiting = useRef<{ region: Region; atRest: boolean } | null>(null);
  const busy = useRef(false);

  const measure = useCallback(
    async (region: Region, atRest: boolean) => {
      waiting.current = { region, atRest };
      if (busy.current) return;
      busy.current = true;
      // Skips ahead to the newest if the map moves faster than it can be measured.
      while (waiting.current) {
        const next: { region: Region; atRest: boolean } = waiting.current;
        waiting.current = null;
        const scale = await measured(map.current, next.region, height);
        if (!(scale > 0) || !Number.isFinite(scale)) continue;
        if (Math.abs(scale / pointsPerMetre.get() - 1) > 0.002) pointsPerMetre.set(scale);
        if (next.atRest) setArea(areaFor(scale));
      }
      busy.current = false;
    },
    [height, map, pointsPerMetre],
  );

  /** For when the map has loaded but not moved yet. */
  const measureNow = useCallback(async () => {
    try {
      const { northEast, southWest } = await map.current!.getMapBoundaries();
      await measure(
        {
          latitude: (northEast.latitude + southWest.latitude) / 2,
          longitude: (northEast.longitude + southWest.longitude) / 2,
          latitudeDelta: northEast.latitude - southWest.latitude,
          longitudeDelta: northEast.longitude - southWest.longitude,
        },
        true,
      );
    } catch {
      // It is measured once it moves.
    }
  }, [map, measure]);

  return { pointsPerMetre, area, measure, measureNow };
}

/** Points per metre, measured on the map itself so it's right when the map is turned, too. */
async function measured(map: MapView | null, region: Region, height: number): Promise<number> {
  const metres = region.latitudeDelta * METRES_PER_DEGREE * 0.2;
  try {
    const [a, b] = await Promise.all([
      map!.pointForCoordinate(region),
      map!.pointForCoordinate(offset(region, metres, 90)),
    ]);
    const scale = Math.hypot(a.x - b.x, a.y - b.y) / metres;
    if (scale > 0 && Number.isFinite(scale)) return scale;
  } catch {
    // The estimate will do.
  }
  return height / (region.latitudeDelta * METRES_PER_DEGREE);
}
