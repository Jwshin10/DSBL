import { createContext, use, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import MapView from 'react-native-maps';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { onScreen, project } from '@/core/mapFrame';
import type { Coordinate } from '@/core/types';

import type { LiveMapState } from './useLiveMap';

/** A map that tells the UI thread where it is. */
export const LiveMap = Animated.createAnimatedComponent(MapView);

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

/** Keeps its middle on a place on the map. Only ever moves: its size never changes. */
export function At({
  coordinate, size, label, onPress, children,
}: {
  coordinate: Coordinate;
  size: number;
  /** For VoiceOver. Without it, VoiceOver skips the icon. */
  label?: string;
  /** For VoiceOver. Taps go to the map. */
  onPress?: () => void;
  children: ReactNode;
}) {
  const { frame } = useMapState();
  const { x, y } = project(coordinate);
  const style = useAnimatedStyle(() => {
    const now = frame.get();
    const p = now && onScreen(now, { x, y });
    if (!p || Math.abs(p.x) > OUTSIDE || Math.abs(p.y) > OUTSIDE) {
      return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }] };
    }
    return { opacity: 1, transform: [{ translateX: p.x - size / 2 }, { translateY: p.y - size / 2 }] };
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
