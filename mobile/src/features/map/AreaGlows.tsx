import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Marker } from 'react-native-maps';

import { areaGlows, glowStrength } from '@/core/glows';
import type { PlaceView } from '@/services/unlockGate';
import { strings } from '@/strings';
import { useTheme } from '@/ui';
import { Glow } from '@/ui/Glow';

/** The part of a glow that can be tapped. */
const TARGET = 110;
/** The same at every zoom, like a pin. */
const SIZE = 200;

/** Faint light over the areas where places out of reach are, brighter where there are more memories. */
export function AreaGlows({
  places, area, onPress,
}: {
  /** Only places that are shown and out of reach. */
  places: readonly PlaceView[];
  /** Size of the areas at this zoom (metres). */
  area: number;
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
      onPress={onPress}
    />
  ));
}

const GlowMarker = memo(function GlowMarker({
  latitude, longitude, placeIDs, memoryCount, onPress,
}: {
  latitude: number;
  longitude: number;
  /** Joined, so that a new list with the same places changes nothing. */
  placeIDs: string;
  memoryCount: number;
  onPress: (placeIDs: string[]) => void;
}) {
  const theme = useTheme();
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
        <View style={styles.glow} pointerEvents="none">
          <Glow size={SIZE} strength={glowStrength(memoryCount)} color={theme.dark ? undefined : '240,158,28'} />
        </View>
      </View>
    </Marker>
  );
});

const styles = StyleSheet.create({
  target: { width: TARGET, height: TARGET },
  glow: { position: 'absolute', left: (TARGET - SIZE) / 2, top: (TARGET - SIZE) / 2 },
});
