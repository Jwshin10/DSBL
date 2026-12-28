import { createContext, use, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView from 'react-native-maps';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { iconScale, onScreen, pointsPerMetre, project } from '@/core/mapFrame';
import type { Coordinate } from '@/core/types';
import { useTheme } from '@/ui';

import type { LiveMapState } from './useLiveMap';

/** A map that tells the UI thread where it is. */
export const LiveMap = Animated.createAnimatedComponent(MapView);

/**
 * For every map's `maxZoomLevel`. The maps library has a limit of 20 by default, and moves a map
 * that comes to rest closer than that back out by itself, much further than the limit. Apple Maps
 * can go closer than 20 in many places, and stops by itself where it can't.
 */
export const NO_ZOOM_LIMIT = 30;

/** Gives the map the colour of old paper. Goes between the map and its icons, so those stay clear. */
export function MapTint() {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: useTheme().mapTint }]} />;
}

/** Icons further than this outside the map aren't drawn (points). */
const OUTSIDE = 2000;

const MapContext = createContext<LiveMapState | null>(null);

export function useMapState(): LiveMapState {
  const state = use(MapContext);
  if (!state) throw new Error('Icons on the map belong inside MapIcons');
  return state;
}

/**
 * Everything drawn on top of a map. Lets every touch through, so dragging and pinching work
 * everywhere. The map says where it was tapped.
 */
export function MapIcons({ state, children }: { state: LiveMapState; children: ReactNode }) {
  const { shown } = state;
  const style = useAnimatedStyle(() => ({ opacity: shown.get() }));
  return (
    <MapContext value={state}>
      <Animated.View pointerEvents="none" style={[styles.layer, style]}>{children}</Animated.View>
    </MapContext>
  );
}

/** Keeps its middle on a place on the map. */
export function At({
  coordinate, size, least = 1, scaling = iconScale, label, onPress, children,
}: {
  coordinate: Coordinate;
  size: number;
  /** Smallest share of its size it shrinks to when the map is zoomed out. Without it, it never shrinks. */
  least?: number;
  /** A worklet that says how large it is drawn at a zoom, never below `least`. */
  scaling?: (perMetre: number, least: number) => number;
  /** For VoiceOver. Without it, VoiceOver skips the icon. */
  label?: string;
  /** For VoiceOver. Taps go to the map. */
  onPress?: () => void;
  children: ReactNode;
}) {
  const { frame } = useMapState();
  const { latitude } = coordinate;
  const { x, y } = project(coordinate);
  const style = useAnimatedStyle(() => {
    const now = frame.get();
    const p = now && onScreen(now, { x, y });
    if (!p || Math.abs(p.x) > OUTSIDE || Math.abs(p.y) > OUTSIDE) {
      // Leaves the rest as it was: a style with a transform is sent to the screen on every frame.
      return { opacity: 0 };
    }
    const scale = scaling(pointsPerMetre(now, latitude), least);
    return {
      opacity: 1,
      transform: [{ translateX: p.x - size / 2 }, { translateY: p.y - size / 2 }, { scale }],
    };
  });
  return (
    <Animated.View
      style={[styles.icon, { width: size, height: size }, style]}
      accessible={label !== undefined}
      accessibilityLabel={label}
      accessibilityRole={onPress && 'button'}
      onAccessibilityTap={onPress}
      accessibilityElementsHidden={label === undefined}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  icon: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
});
