import { StyleSheet, View } from 'react-native';
import { Marker } from 'react-native-maps';

import { tuning } from '@/core/tuning';
import { useGate, useLocationState } from '@/features/hooks';
import { strings } from '@/strings';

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
    <Marker
      identifier="you"
      coordinate={{ latitude: fix.latitude, longitude: fix.longitude }}
      zIndex={3}
      onPress={(event) => {
        event.stopPropagation();
        onPress?.();
      }}
      accessibilityLabel={strings.map.you}
    >
      <View style={[styles.halo, unsure && { opacity: 0.5 }]}>
        <View style={styles.dot} />
      </View>
    </Marker>
  );
}

const BLUE = '#3478F6';
const styles = StyleSheet.create({
  halo: {
    width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(52,120,246,0.25)',
  },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: BLUE, borderWidth: 3, borderColor: '#fff' },
});
