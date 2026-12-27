import type { AreaGlow } from '@/core/glows';
import { glowStrength } from '@/core/glows';
import { strings } from '@/strings';
import { useTheme } from '@/ui';
import { Glow } from '@/ui/Glow';

import { At } from './MapIcons';

/** The same at every zoom, like a pin. */
const SIZE = 200;

/** Faint light over the areas where places out of reach are, brighter where there are more memories. */
export function AreaGlows({
  glows, onPress,
}: { glows: readonly AreaGlow[]; onPress: (placeIDs: string[]) => void }) {
  const theme = useTheme();
  return glows.map(({ key, coordinate, memoryCount, placeIDs }) => (
    <At
      key={key}
      coordinate={coordinate}
      size={SIZE}
      label={strings.map.around(memoryCount)}
      onPress={() => onPress(placeIDs)}
    >
      <Glow size={SIZE} strength={glowStrength(memoryCount)} color={theme.dark ? undefined : '240,158,28'} />
    </At>
  ));
}
