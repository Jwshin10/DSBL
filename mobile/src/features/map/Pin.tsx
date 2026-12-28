import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { PlaceView } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Icon, useTheme } from '@/ui';
import { formatDistance } from '@/ui/format';

import { At } from './MapIcons';

type Props = { place: PlaceView; selected: boolean; onPress: (id: string) => void };

/** A place on the map. Shows only what a locked place may show. */
export const Pin = memo(
  function Pin({ place, selected, onPress }: Props) {
    const theme = useTheme();
    const { open, memoryCount, friend } = place;
    const size = selected ? 48 : 40;
    return (
      <At
        coordinate={place.coordinate}
        size={84}
        least={0.28}
        onPress={() => onPress(place.id)}
        label={strings.map.pin(
          place.name ?? strings.common.unnamedPlace,
          memoryCount,
          open,
          place.distance === null ? null : formatDistance(place.distance),
          friend?.username,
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
                borderColor: open ? theme.glow : selected ? theme.sea : theme.line,
              },
            ]}
          >
            {friend && <Icon name="person.fill" size={13} color={open ? theme.onGlow : theme.secondary} />}
            <Icon name={open ? 'lock.open.fill' : 'lock.fill'} size={friend ? 13 : 16} color={open ? theme.onGlow : theme.secondary} />
            {memoryCount > 1 && (
              <Text allowFontScaling={false} style={[styles.count, { color: open ? theme.onGlow : theme.text }]}>
                {memoryCount}
              </Text>
            )}
          </View>
        </View>
      </At>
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

const styles = StyleSheet.create({
  area: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 84, height: 84, borderRadius: 42, opacity: 0.3 },
  pin: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, flexDirection: 'row', gap: 2 },
  count: { fontSize: 12, fontWeight: '700' },
});
