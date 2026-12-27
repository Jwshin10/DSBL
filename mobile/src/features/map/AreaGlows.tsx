import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Marker } from 'react-native-maps';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { areaGlows, glowStrength } from '@/core/glows';
import type { PlaceView } from '@/services/unlockGate';
import { strings } from '@/strings';
import { useTheme } from '@/ui';
import { Glow } from '@/ui/Glow';

/** The part of a glow that can be tapped. */
const TARGET = 110;
const SIZE = 300;

/** Faint light over the areas where places out of reach are, brighter where there are more memories. */
export function AreaGlows({
  places, area, pointsPerMetre, onPress,
}: {
  /** Only places that are shown and out of reach. */
  places: readonly PlaceView[];
  area: number;
  pointsPerMetre: SharedValue<number>;
  onPress: (placeIDs: string[]) => void;
}) {
  const glows = useMemo(() => areaGlows(places, area), [area, places]);
  return glows.map((glow) => (
    <GlowMarker
      key={glow.key}
      latitude={glow.coordinate.latitude}
      longitude={glow.coordinate.longitude}
      placeIDs={glow.placeIDs.join(' ')}
      memoryCount={glow.memoryCount}
      area={area}
      pointsPerMetre={pointsPerMetre}
      onPress={onPress}
    />
  ));
}

const GlowMarker = memo(function GlowMarker({
  latitude, longitude, placeIDs, memoryCount, area, pointsPerMetre, onPress,
}: {
  latitude: number;
  longitude: number;
  /** Joined, so that a new list with the same places changes nothing. */
  placeIDs: string;
  memoryCount: number;
  area: number;
  pointsPerMetre: SharedValue<number>;
  onPress: (placeIDs: string[]) => void;
}) {
  const theme = useTheme();
  // Wide enough to cover the whole area, corners included.
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: (area * 2.4 * pointsPerMetre.get()) / SIZE }],
  }));
  return (
    <Marker
      coordinate={{ latitude, longitude }}
      zIndex={0}
      onPress={(event) => {
        event.stopPropagation();
        onPress(placeIDs.split(' '));
      }}
      accessibilityLabel={strings.map.around(memoryCount)}
    >
      <View style={styles.target}>
        <Animated.View style={[styles.glow, style]} pointerEvents="none">
          <Glow size={SIZE} strength={glowStrength(memoryCount)} color={theme.dark ? undefined : '240,158,28'} />
        </Animated.View>
      </View>
    </Marker>
  );
});

const styles = StyleSheet.create({
  target: { width: TARGET, height: TARGET },
  glow: { position: 'absolute', left: (TARGET - SIZE) / 2, top: (TARGET - SIZE) / 2 },
});
