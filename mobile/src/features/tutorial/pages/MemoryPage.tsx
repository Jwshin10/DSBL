import { StyleSheet, View } from 'react-native';

import { CaptionBacking } from '@/features/look/CaptionBacking';
import { strings } from '@/strings';
import { darkTheme, RoundButton, space, T } from '@/ui';
import { formatDate } from '@/ui/format';

import { PixelPicture } from '../PixelPicture';
import { Spot } from '../Stage';

const nothing = () => {};
const TAKEN = new Date(2025, 5, 14, 19, 42).getTime();
const look = { size: 46, theme: darkTheme, background: darkTheme.raised, onPress: nothing };

export function MemoryPage() {
  return (
    <View style={styles.page}>
      <PixelPicture scene="harbour" />
      <View style={styles.close}>
        <RoundButton {...look} size={44} icon="close" label={strings.common.close} />
      </View>
      <View style={styles.caption}>
        <CaptionBacking>
          <T color="#fff" style={styles.shadow}>{strings.tutorial.sample.note}</T>
          <T variant="label" color={darkTheme.text} style={styles.shadow}>{formatDate(TAKEN)}</T>
        </CaptionBacking>
        <Spot id="actions" style={styles.actions}>
          <RoundButton {...look} icon="pencil" label={strings.doodle.edit('photo')} />
          <RoundButton {...look} icon="place" label={strings.memory.place} />
          <RoundButton {...look} tint={darkTheme.danger} icon="trash" label={strings.memory.delete} />
        </Spot>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, minHeight: 340, backgroundColor: '#000' },
  close: { position: 'absolute', top: space.s, right: space.m },
  caption: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.l, paddingBottom: space.m, gap: space.s },
  shadow: { textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 8 },
  actions: { flexDirection: 'row', alignSelf: 'flex-start', gap: space.m },
});
