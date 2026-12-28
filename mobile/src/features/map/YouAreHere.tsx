import { useIsFocused } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { tuning } from '@/core/tuning';
import { useAppActive, useGate, useLocationState } from '@/features/hooks';
import { strings } from '@/strings';

import { At } from './MapIcons';
import { useHeading } from './useHeading';

/** Whether the phone's own marker is the better one: it shades the whole area you could be in. */
export function usePhoneMarker(): boolean {
  const { fake, precise } = useLocationState();
  return fake === null && !precise;
}

/**
 * The user's position, from the same fixes that open places. The phone's own marker always sits
 * under the pins, so a memory saved right here would hide it.
 */
export function YouAreHere({ onPress }: { onPress?: () => void }) {
  const { fix } = useGate();
  const phoneMarker = usePhoneMarker();
  // iOS reports a position it doesn't know as infinitely inaccurate.
  if (!fix || phoneMarker || !Number.isFinite(fix.accuracy)) return null;
  const unsure = fix.accuracy > tuning.fallbackAccuracy;
  return (
    <At coordinate={fix} size={36} least={0.4} label={strings.map.you} onPress={onPress}>
      <View style={[styles.halo, unsure && { opacity: 0.5 }]} />
      <Beam />
      <View style={[styles.dot, unsure && { opacity: 0.5 }]} />
    </At>
  );
}

/** Half the angle of the beam in the picture (degrees). */
const HALF = 26;

/** Points where the phone points, wider when the compass is less sure. */
function Beam() {
  const visible = useIsFocused();
  const active = useAppActive();
  const { turn, within, shown } = useHeading(visible && active);
  const style = useAnimatedStyle(() => {
    const wide = Math.tan((Math.max(HALF, within.get()) * Math.PI) / 180) / Math.tan((HALF * Math.PI) / 180);
    return { opacity: shown.get(), transform: [{ rotate: `${turn.get()}deg` }, { scaleX: wide }] };
  });
  return <Animated.Image source={require('../../../assets/images/beam.png')} style={[styles.beam, style]} />;
}

const BLUE = '#3478F6';
const styles = StyleSheet.create({
  halo: {
    position: 'absolute', width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(52,120,246,0.25)',
  },
  beam: { position: 'absolute', left: -42, top: -42, width: 120, height: 120 },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: BLUE, borderWidth: 3, borderColor: '#fff' },
});
