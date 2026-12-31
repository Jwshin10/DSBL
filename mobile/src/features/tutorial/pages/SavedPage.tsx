import { StyleSheet, View } from 'react-native';

import type { Seal } from '@/core/types';
import { SealPicker } from '@/features/saving/SealPicker';
import { strings } from '@/strings';
import { Button, Icon, PixelBox, PixelDisc, RoundButton, space, T, useTheme } from '@/ui';

import { PixelPicture } from '../PixelPicture';
import { Spot } from '../Stage';
import { samplePlace } from './MockMap';

const nothing = () => {};
const chosen: Seal = 'star';

/** What shows once a memory has been saved. */
export function SavedPage() {
  const theme = useTheme();
  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <View style={styles.saved}>
        <PixelBox fill={theme.surface} line={theme.line} style={styles.card}>
          <View style={styles.picture}>
            <PixelPicture scene="harbour" />
          </View>
          <View style={styles.stamp}>
            <PixelDisc size={64} fill={theme.glow} line={theme.line} shade={theme.glowShade} />
            <Icon name={`seal-${chosen}`} tone="cream" size={32} color={theme.onGlow} />
          </View>
        </PixelBox>
        <Spot id="pencil">
          <RoundButton icon="pencil" label={strings.doodle.edit('photo')} onPress={nothing} />
        </Spot>
      </View>
      <View style={styles.words}>
        <T variant="heading" center>{strings.saving.sealed(samplePlace)}</T>
        <T dim center>{strings.saving.sealedOpen}</T>
      </View>
      <View style={{ alignItems: 'center', gap: space.m }}>
        <Spot id="seal" style={{ alignItems: 'center', gap: space.s }}>
          <T variant="small" dim center>{strings.seal.choose}</T>
          <SealPicker chosen={chosen} onPick={nothing} />
        </Spot>
        <Spot id="done" style={styles.buttons}>
          <Button kind="danger" icon="trash" label={strings.saving.discard} onPress={nothing} />
          <Button kind="primary" label={strings.common.done} onPress={nothing} />
        </Spot>
      </View>
    </View>
  );
}

/** How far the seal hangs over the picture's corner. */
const OVERHANG = 12;

// As in Sealed.tsx.
const styles = StyleSheet.create({
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: space.l },
  saved: { flexDirection: 'row', alignItems: 'center', gap: space.s, padding: space.m },
  card: { width: 200, height: 250, padding: 10 },
  picture: { flex: 1, overflow: 'hidden' },
  stamp: {
    position: 'absolute', left: -OVERHANG, bottom: -OVERHANG, width: 64, height: 64,
    alignItems: 'center', justifyContent: 'center',
  },
  words: { gap: space.s, padding: space.l },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.m },
});
