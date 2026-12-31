import { StyleSheet, View } from 'react-native';

import { strings } from '@/strings';
import { Button, Card, Icon, PixelFrame, space, T, useTheme } from '@/ui';
import { formatDateTime, formatDuration } from '@/ui/format';

import { PixelPicture } from '../PixelPicture';
import { Spot } from '../Stage';

const s = strings.suggestions;
const nothing = () => {};
const TAKEN = new Date(2025, 5, 14, 19, 42).getTime();
/** One row, so the whole choice fits above the words on a small phone. */
const TILES = [
  { scene: 'harbour', picked: true },
  { scene: 'garden', picked: false },
  { scene: 'hills', picked: true, video: 12_000 },
] as const;
const PICKED = TILES.filter((tile) => tile.picked).length;

export function SuggestionsPage() {
  const theme = useTheme();
  return (
    <View style={{ flexGrow: 1, padding: space.m, backgroundColor: theme.background }}>
      <Card>
        <Spot id="pick" style={{ gap: space.s + 4 }}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <T variant="heading">{strings.tutorial.sample.area}</T>
              <View style={styles.date}>
                <Icon name="calendar" size={16} color={theme.secondary} />
                <T dim variant="small" style={{ flexShrink: 1 }}>{formatDateTime(TAKEN)}</T>
                <Icon name="pencil" size={16} />
              </View>
            </View>
            <T variant="label">{s.selectAll}</T>
          </View>
          <T dim variant="small">{s.holdHint}</T>
          <View style={styles.grid}>
            {TILES.map((tile) => <Tile key={tile.scene} {...tile} />)}
          </View>
        </Spot>
        <T dim variant="small">{s.leftOut(TILES.length - PICKED)}</T>
        <Spot id="answer" style={{ gap: space.s + 4 }}>
          <Button kind="primary" label={s.save(PICKED)} onPress={nothing} />
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button style={{ flex: 1 }} label={s.skip} onPress={nothing} />
            <Button style={{ flex: 1 }} label={s.notNow} onPress={nothing} />
          </View>
        </Spot>
      </Card>
    </View>
  );
}

function Tile({ scene, picked, video }: { scene: 'harbour' | 'hills' | 'garden'; picked: boolean; video?: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: theme.raised, borderColor: picked ? theme.sea : theme.line, borderWidth: picked ? 4 : 2 }]}>
      <PixelPicture scene={scene} />
      <View style={styles.check}>
        <PixelFrame fill={picked ? theme.sea : theme.surface} line={theme.line} />
        {picked && <Icon name="check" size={16} color={theme.onSea} />}
      </View>
      {video !== undefined && (
        <View style={styles.tag}>
          <Icon name="play" size={16} color="#fff" />
          <T variant="small" color="#fff" maxFontSizeMultiplier={1.3}>{formatDuration(video)}</T>
        </View>
      )}
    </View>
  );
}

/** As on the real card, in `suggestions/MomentCard`. */
const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  date: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: { width: '31.8%', aspectRatio: 1, overflow: 'hidden', alignSelf: 'flex-start' },
  check: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  tag: {
    position: 'absolute', bottom: 5, left: 5, flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: 'rgba(36,26,23,0.72)', paddingHorizontal: 5, minHeight: 20,
  },
});
