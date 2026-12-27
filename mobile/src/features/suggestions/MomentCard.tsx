import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { Moment } from '@/core/moments';
import { pickFew } from '@/core/oldPhotos';
import type { FoundAsset } from '@/core/types';
import { useAreaName } from '@/features/hooks';
import { strings } from '@/strings';
import { Button, Card, Icon, inputStyle, radius, space, T, useTheme } from '@/ui';
import { formatDateTime, formatDuration } from '@/ui/format';

const COLLAPSED = 12;

export type MomentActions = {
  onSave: (chosen: FoundAsset[], note: string) => void;
  onSkip: () => void;
  onNotNow: () => void;
  /** Offered after skipping two moments at the same place. */
  onIgnore?: (name: string | null) => void;
  onChangeDate: () => void;
};

export function MomentCard({
  moment, preselect, onSave, onSkip, onNotNow, onIgnore, onChangeDate,
}: { moment: Moment; preselect: boolean } & MomentActions) {
  const theme = useTheme();
  const name = useAreaName(moment.coordinate);
  const [few] = useState<ReadonlySet<string>>(
    () => new Set(preselect ? pickFew(moment.assets).map((a) => a.assetID) : []),
  );
  const [chosen, setChosen] = useState(few);
  const [expanded, setExpanded] = useState(false);
  const [note, setNote] = useState('');
  // Chosen ones first, so none of them is hidden behind "Show all".
  const assets = [
    ...moment.assets.filter((a) => few.has(a.assetID)),
    ...moment.assets.filter((a) => !few.has(a.assetID)),
  ];
  const shown = expanded ? assets : assets.slice(0, COLLAPSED);
  const picked = assets.filter((a) => chosen.has(a.assetID));
  const title = moment.coordinate ? (name ?? strings.common.unnamedPlace) : strings.suggestions.unknownPlace;
  const date = moment.startsAt === null ? strings.suggestions.unknownDate : formatDateTime(moment.startsAt);

  function toggle(id: string) {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  }

  return (
    <Card>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <T variant="heading">{title}</T>
          <Pressable accessibilityRole="button" accessibilityHint={strings.suggestions.changeDate} onPress={onChangeDate} hitSlop={8}>
            <T dim variant="small">{date}</T>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          hitSlop={10}
          onPress={() =>
            setChosen(picked.length === assets.length ? new Set() : new Set(assets.map((a) => a.assetID)))
          }
        >
          <T variant="small" style={{ fontWeight: '600' }}>
            {picked.length === assets.length ? strings.suggestions.selectNone : strings.suggestions.selectAll}
          </T>
        </Pressable>
      </View>

      <View style={styles.grid}>
        {shown.map((asset, i) => (
          <Tile
            key={asset.assetID}
            asset={asset}
            selected={chosen.has(asset.assetID)}
            label={strings.suggestions.item(asset.kind, i + 1, assets.length, moment.missingLocation.includes(asset.assetID))}
            missing={moment.missingLocation.includes(asset.assetID)}
            onPress={() => toggle(asset.assetID)}
          />
        ))}
      </View>
      {shown.length < assets.length && (
        <Button kind="plain" label={strings.suggestions.showAll(assets.length)} onPress={() => setExpanded(true)} />
      )}

      {picked.length > 0 && (
        <TextInput
          style={inputStyle(theme)}
          value={note}
          onChangeText={setNote}
          multiline
          placeholder={strings.suggestions.notePlaceholder}
          placeholderTextColor={theme.secondary}
          accessibilityLabel={strings.suggestions.notePlaceholder}
        />
      )}
      <Button
        kind="primary"
        label={strings.suggestions.save(picked.length)}
        disabled={picked.length === 0}
        onPress={() => onSave(picked, note)}
      />
      <View style={styles.row}>
        <Button style={styles.half} label={strings.suggestions.skip} onPress={onSkip} />
        <Button style={styles.half} label={strings.suggestions.notNow} onPress={onNotNow} />
      </View>
      {onIgnore && (
        <Button kind="plain" icon="eye.slash" label={strings.suggestions.ignoreHere} onPress={() => onIgnore(name)} />
      )}
    </Card>
  );
}

export function Tile({
  asset, uri = asset.assetID, selected, missing, label, onPress,
}: {
  asset: Pick<FoundAsset, 'assetID' | 'kind' | 'durationMs'>;
  uri?: string;
  selected: boolean;
  missing: boolean;
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.tile, { backgroundColor: theme.raised }, selected && { borderColor: theme.sea, borderWidth: 3 }]}
    >
      <Image source={uri} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={asset.assetID} />
      <View style={[styles.check, { backgroundColor: selected ? theme.sea : 'rgba(0,0,0,0.35)' }]}>
        {selected && <Icon name="checkmark" size={14} color={theme.onSea} />}
      </View>
      <View style={styles.tags}>
        {asset.kind === 'video' && (
          <View style={styles.tag}>
            <Icon name="play.fill" size={11} color="#fff" />
            {asset.durationMs !== null && <T variant="small" color="#fff" maxFontSizeMultiplier={1.3}>{formatDuration(asset.durationMs)}</T>}
          </View>
        )}
        {missing && (
          <View style={styles.tag}>
            <Icon name="mappin.slash" size={13} color="#fff" />
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: { width: '31.8%', aspectRatio: 1, borderRadius: radius.s, overflow: 'hidden' },
  check: {
    position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12,
    borderWidth: 1.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center',
  },
  tags: { position: 'absolute', bottom: 5, left: 5, flexDirection: 'row', gap: 4 },
  tag: {
    flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 6, paddingHorizontal: 5, minHeight: 20,
  },
  row: { flexDirection: 'row', gap: space.s },
  half: { flex: 1 },
});
