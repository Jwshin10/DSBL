import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { GLOW_LEAST, glowStrength, type AreaGlow } from '@/core/glows';
import { strings } from '@/strings';
import { useTheme } from '@/ui';
import { Glow } from '@/ui/Glow';

import { At } from './MapIcons';

/** Close up. Zooming out, glows shrink like pins. */
const SIZE = 170;
const SPARK = 44;

/** Soft lights over the areas where places out of sight are, brighter where there are more memories. */
export const AreaGlows = memo(function AreaGlows({
  glows, onPress,
}: { glows: readonly AreaGlow[]; onPress: (placeIDs: string[]) => void }) {
  const { dark } = useTheme();
  return glows.map(({ key, coordinate, memoryCount, placeIDs }) => {
    const strength = glowStrength(memoryCount);
    return (
      <At
        key={key}
        coordinate={coordinate}
        size={SIZE}
        least={GLOW_LEAST}
        label={strings.map.around(memoryCount)}
        onPress={() => onPress(placeIDs)}
      >
        <Animated.View entering={FadeIn.duration(300)} style={styles.light}>
          <Glow size={SIZE} strength={strength} color={dark ? undefined : '240,158,28'} />
          <Glow
            size={SPARK}
            strength={Math.min(1, strength + 0.25)}
            color={dark ? '255,246,214' : '226,120,0'}
            style={styles.spark}
          />
        </Animated.View>
      </At>
    );
  });
});

const styles = StyleSheet.create({
  light: { width: SIZE, height: SIZE },
  spark: { position: 'absolute', left: (SIZE - SPARK) / 2, top: (SIZE - SPARK) / 2 },
});
