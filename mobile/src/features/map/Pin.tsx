import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Marker } from 'react-native-maps';

import type { Coordinate } from '@/core/types';
import type { PlaceView } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Icon, useTheme } from '@/ui';
import { formatDistance } from '@/ui/format';

type Props = { place: PlaceView; selected: boolean; onPress: (id: string) => void };

/** A place on the map. Shows only what a locked place may show. */
export const Pin = memo(
  function Pin({ place, selected, onPress }: Props) {
    const theme = useTheme();
    const { open, memoryCount } = place;
    const size = selected ? 48 : 40;
    return (
      <Marker
        identifier={place.id}
        coordinate={place.coordinate}
        onPress={(event) => {
          event.stopPropagation();
          onPress(place.id);
        }}
        zIndex={open ? 2 : selected ? 1 : 0}
        accessibilityLabel={strings.map.pin(
          place.name ?? strings.common.unnamedPlace,
          memoryCount,
          open,
          place.distance === null ? null : formatDistance(place.distance),
        )}
      >
        <View style={styles.area}>
          {open && <View style={[styles.halo, { backgroundColor: theme.glow }]} />}
          <View
            style={[
              styles.pin,
              {
                width: size, height: size, borderRadius: size / 2,
                backgroundColor: open ? theme.glow : theme.surface,
                borderColor: open || selected ? theme.glow : theme.line,
              },
            ]}
          >
            <Icon name={open ? 'lock.open.fill' : 'lock.fill'} size={16} color={open ? theme.onGlow : theme.secondary} />
            {memoryCount > 1 && (
              <Text allowFontScaling={false} style={[styles.count, { color: open ? theme.onGlow : theme.text }]}>
                {memoryCount}
              </Text>
            )}
          </View>
        </View>
      </Marker>
    );
  },
  (a, b) =>
    a.selected === b.selected &&
    a.onPress === b.onPress &&
    a.place.open === b.place.open &&
    a.place.name === b.place.name &&
    a.place.memoryCount === b.place.memoryCount &&
    a.place.coordinate.latitude === b.place.coordinate.latitude &&
    a.place.coordinate.longitude === b.place.coordinate.longitude,
);

export function FakeMarker({ at }: { at: Coordinate }) {
  return (
    <Marker coordinate={at} accessibilityLabel={strings.map.you} tracksViewChanges={false}>
      <View style={styles.fake} />
    </Marker>
  );
}

const styles = StyleSheet.create({
  area: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 84, height: 84, borderRadius: 42, opacity: 0.3 },
  pin: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, flexDirection: 'row', gap: 2 },
  count: { fontSize: 12, fontWeight: '700' },
  fake: {
    width: 20, height: 20, borderRadius: 10, backgroundColor: '#3478F6', borderWidth: 3, borderColor: '#fff',
  },
});
