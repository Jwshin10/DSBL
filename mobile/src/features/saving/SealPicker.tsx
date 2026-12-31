import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SEALS, type Seal } from '@/core/types';
import { strings } from '@/strings';
import { Icon, PixelFrame, space, useTheme } from '@/ui';

const SIZE = 56;

/** The seals, four to a row. The chosen one is filled in and ticked. */
export const SealPicker = memo(function SealPicker({ chosen, onPick }: { chosen: Seal | null; onPick: (seal: Seal) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      {SEALS.map((seal) => {
        const on = seal === chosen;
        return (
          <Pressable
            key={seal}
            accessibilityRole="button"
            accessibilityLabel={strings.seal.names[seal]}
            accessibilityState={{ selected: on }}
            onPress={() => onPick(seal)}
            style={styles.seal}
          >
            <PixelFrame fill={on ? theme.sea : theme.raised} line={theme.line} />
            <Icon name={`seal-${seal}`} size={32} color={on ? theme.onSea : theme.text} />
            {on && (
              <View style={styles.tick}>
                <Icon name="check" size={16} color={theme.onSea} />
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignSelf: 'center',
    gap: space.s, width: 4 * SIZE + 3 * space.s,
  },
  seal: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  tick: { position: 'absolute', right: 2, bottom: 2 },
});
