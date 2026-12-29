import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { glowScale, iconScale, openScale, pointsPerMetre } from '@/core/mapFrame';
import type { Coordinate } from '@/core/types';
import type { PlaceView } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Icon, PIXEL_FONT, PixelDisc, useTheme } from '@/ui';
import { formatDistance } from '@/ui/format';

import { At, useMapState } from './MapIcons';

/** Smallest share of its size a pin shrinks to when the map is zoomed out. */
const LEAST = 0.28;
const BADGE = 22;

type Props = { place: PlaceView; selected: boolean; onPress: (id: string) => void };

/** Rounded as VoiceOver says it, so the pin is only drawn again when that changes. */
const spokenDistance = ({ distance }: PlaceView) => (distance === null ? null : formatDistance(distance));

/** A place on the map. Shows only what a locked place may show. */
export const Pin = memo(
  function Pin({ place, selected, onPress }: Props) {
    const theme = useTheme();
    const { open, memoryCount, friend } = place;
    const alone = !friend && memoryCount === 1;
    // Whose it is, the lock and a number need more room.
    const size = (selected ? 48 : 40) + (friend && memoryCount > 1 ? 8 : 0);
    return (
      <At
        coordinate={place.coordinate}
        size={84}
        least={LEAST}
        scaling={open ? openScale : iconScale}
        onPress={() => onPress(place.id)}
        label={strings.map.pin(
          place.name ?? strings.common.unnamedPlace,
          memoryCount,
          open,
          spokenDistance(place),
          friend?.username,
          place.seal ? strings.seal.names[place.seal] : undefined,
        )}
      >
        <View style={styles.area}>
          {open && <Glow coordinate={place.coordinate} color={theme.glow} />}
          <View style={[styles.pin, { width: size, height: size }]}>
            <PixelDisc
              size={size}
              fill={open ? theme.glow : theme.surface}
              line={selected ? theme.sea : theme.line}
              shade={open ? theme.glowShade : theme.shade}
            />
            {friend && <Icon name="person" size={16} color={open ? theme.onGlow : theme.text} />}
            <View style={friend && styles.beside}>
              <Icon
                name={open ? 'unlock' : 'lock'}
                size={alone ? 21 : 16}
                tone={open ? 'cream' : undefined}
                color={open ? theme.onGlow : theme.text}
              />
            </View>
            {memoryCount > 1 && (
              <Text allowFontScaling={false} style={[styles.count, { color: open ? theme.onGlow : theme.text }]}>
                {memoryCount}
              </Text>
            )}
            {place.seal && (
              <View style={styles.seal}>
                <PixelDisc size={BADGE} fill={theme.surface} line={theme.line} />
                <Icon name={`seal-${place.seal}`} size={16} />
              </View>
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
    a.place.seal === b.place.seal &&
    a.place.memoryCount === b.place.memoryCount &&
    a.place.coordinate.latitude === b.place.coordinate.latitude &&
    a.place.coordinate.longitude === b.place.coordinate.longitude &&
    a.place.friend?.username === b.place.friend?.username &&
    spokenDistance(a.place) === spokenDistance(b.place),
);

function Glow({ coordinate: { latitude }, color }: { coordinate: Coordinate; color: string }) {
  const { frame } = useMapState();
  const style = useAnimatedStyle(() => {
    const now = frame.get();
    return { transform: [{ scale: now ? glowScale(openScale(pointsPerMetre(now, latitude), LEAST)) : 1 }] };
  });
  return <Animated.View style={[styles.halo, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  area: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 84, height: 84, borderRadius: 42, opacity: 0.3 },
  // The icons have room around them already.
  pin: { alignItems: 'center', justifyContent: 'center', flexDirection: 'row', paddingBottom: 2 },
  beside: { marginLeft: -3 },
  seal: {
    position: 'absolute', top: -8, right: -9, width: BADGE, height: BADGE,
    alignItems: 'center', justifyContent: 'center',
  },
  count: { fontFamily: PIXEL_FONT, fontSize: 17, lineHeight: 18, marginLeft: 1 },
});
