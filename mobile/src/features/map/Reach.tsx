import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Marker } from 'react-native-maps';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { tuning } from '@/core/tuning';
import { useGate } from '@/features/hooks';
import { useTheme } from '@/ui';

import { appearsAt, DASH, roomFor } from './dashes';

/** Room the rings reserve on the map. They may be larger. */
const BOX = 300;
/** Rings smaller than this would hide behind the user's own dot. */
const SMALLEST = 19;

/**
 * Dashed rings around the user: memories open within the inner one and can be seen within the
 * outer. Drawn as views because the map would stretch its own dashes while zooming.
 */
export function Reach({ pointsPerMetre }: { pointsPerMetre: SharedValue<number> }) {
  const { fix, status } = useGate();
  const color = useTheme().dark ? '255,214,92' : '176,98,20';
  if (!fix || status === 'approximate' || !(fix.accuracy <= tuning.usableAccuracy)) return null;
  return (
    <Marker
      identifier="reach"
      coordinate={{ latitude: fix.latitude, longitude: fix.longitude }}
      zIndex={1}
      tappable={false}
      accessible={false}
    >
      <View style={styles.box} pointerEvents="none">
        <Ring metres={tuning.viewRadius} most={96} color={color} line={0.55} fill={0.05} scale={pointsPerMetre} />
        <Ring metres={tuning.unlockRadius} most={48} color={color} line={0.8} fill={0.12} scale={pointsPerMetre} />
      </View>
    </Marker>
  );
}

type RingProps = {
  metres: number;
  /** Most dashes, for when the ring fills the screen. */
  most: number;
  color: string;
  line: number;
  fill: number;
  scale: SharedValue<number>;
};

const Ring = memo(function Ring({ metres, most, color, line, fill, scale }: RingProps) {
  const inside = useAnimatedStyle(() => {
    const radius = metres * scale.get();
    return { opacity: radius < SMALLEST ? 0 : 1, transform: [{ scale: radius / 50 }] };
  });
  return (
    <>
      <Animated.View style={[styles.inside, { backgroundColor: `rgba(${color},${fill})` }, inside]} />
      {Array.from({ length: most }, (_, i) => (
        <Dash
          key={i}
          turn={(i * 360) / most}
          count={appearsAt(i, most, 6)}
          metres={metres}
          scale={scale}
          color={`rgba(${color},${line})`}
        />
      ))}
    </>
  );
});

function Dash({
  turn, count, metres, scale, color,
}: { turn: number; count: number; metres: number; scale: SharedValue<number>; color: string }) {
  const style = useAnimatedStyle(() => {
    const radius = metres * scale.get();
    return {
      opacity: radius < SMALLEST ? 0 : roomFor(count, radius),
      transform: [{ rotate: `${turn}deg` }, { translateY: -radius }],
    };
  });
  return <Animated.View style={[styles.dash, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  box: { width: BOX, height: BOX },
  inside: { position: 'absolute', left: BOX / 2 - 50, top: BOX / 2 - 50, width: 100, height: 100, borderRadius: 50 },
  dash: {
    position: 'absolute', left: (BOX - DASH.length) / 2, top: (BOX - DASH.thickness) / 2,
    width: DASH.length, height: DASH.thickness, borderRadius: 1,
  },
});
