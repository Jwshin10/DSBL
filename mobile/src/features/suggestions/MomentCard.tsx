import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Moment } from '@/core/moments';
import { tuning } from '@/core/tuning';
import type { FoundAsset } from '@/core/types';
import { DoodleStrip } from '@/features/doodle/DoodleButton';
import { useAreaName } from '@/features/hooks';
import { Preview } from '@/features/saving/Preview';
import { strings } from '@/strings';
import { Button, Card, Icon, Input, PixelFrame, space, T, useTheme } from '@/ui';
import { formatDateTime, formatDuration } from '@/ui/format';

import { LargeView } from './LargeView';

const COLLAPSED = 12;

export type MomentActions = {
  /** `doodles` has what was drawn, by asset. */
  onSave: (chosen: FoundAsset[], note: string, doodles: ReadonlyMap<string, string>) => void;
  onSkip: () => void;
  onNotNow: () => void;
  /** Offered after skipping two moments at the same place. */
  onIgnore?: (name: string | null) => void;
  onChangeDate: () => void;
};

/** What was chosen and typed on a card. */
export type CardState = {
  chosen: ReadonlySet<string>;
  expanded: boolean;
  note: string;
  doodles: ReadonlyMap<string, string>;
};

export function MomentCard({
  moment, kept, onSave, onSkip, onNotNow, onIgnore, onChangeDate,
}: {
  moment: Moment;
  /** By moment. The list drops cards scrolled far away, and this outlives them. */
  kept?: Map<string, CardState>;
} & MomentActions) {
  const theme = useTheme();
  const name = useAreaName(moment.coordinate);
  const [before] = useState(() => kept?.get(moment.key));
  // Nothing is preselected.
  const [chosen, setChosen] = useState<ReadonlySet<string>>(before?.chosen ?? new Set());
  const [expanded, setExpanded] = useState(before?.expanded ?? false);
  const [note, setNote] = useState(before?.note ?? '');
  const [doodles, setDoodles] = useState<ReadonlyMap<string, string>>(before?.doodles ?? new Map());
  useEffect(() => {
    kept?.set(moment.key, { chosen, expanded, note, doodles });
  }, [kept, moment.key, chosen, expanded, note, doodles]);
  const { assets } = moment;
  const shown = expanded ? assets : assets.slice(0, COLLAPSED);
  const picked = assets.filter((a) => chosen.has(a.assetID));
  const title = moment.coordinate ? (name ?? strings.common.unnamedPlace) : strings.suggestions.unknownPlace;
  const date = moment.startsAt === null ? strings.suggestions.unknownDate : formatDateTime(moment.startsAt);

  const missing = useMemo(() => new Set(moment.missingLocation), [moment.missingLocation]);
  const toggle = useCallback((id: string) => setChosen((ids) => toggled(ids, id)), []);

  return (
    <Card>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <T variant="heading">{title}</T>
          <Pressable accessibilityRole="button" accessibilityHint={strings.suggestions.changeDate} onPress={onChangeDate} hitSlop={{ top: 4, bottom: 10, left: 8, right: 8 }} style={styles.date}>
            <Icon name="calendar" size={16} color={theme.secondary} />
            <T dim variant="small">{date}</T>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          hitSlop={12}
          onPress={() =>
            setChosen(picked.length === assets.length ? new Set() : new Set(assets.map((a) => a.assetID)))
          }
        >
          <T variant="label">
            {picked.length === assets.length ? strings.suggestions.selectNone : strings.suggestions.selectAll}
          </T>
        </Pressable>
      </View>

      <T dim variant="small">{strings.suggestions.holdHint}</T>
      <View style={styles.grid}>
        {shown.map((asset, i) => (
          <Tile
            key={asset.assetID}
            asset={asset}
            selected={chosen.has(asset.assetID)}
            label={strings.suggestions.item(asset.kind, i + 1, assets.length, missing.has(asset.assetID))}
            missing={missing.has(asset.assetID)}
            onPress={toggle}
          />
        ))}
      </View>
      {shown.length < assets.length && (
        <Button kind="plain" label={strings.suggestions.showAll(assets.length)} onPress={() => setExpanded(true)} />
      )}

      <DoodleStrip
        items={picked.map((a) => ({ key: a.assetID, uri: a.assetID, kind: a.kind === 'video' ? 'video' : 'photo' }))}
        doodles={doodles}
        onChange={(key, doodle) => setDoodles((all) => withDoodle(all, key, doodle))}
      />
      {picked.length > 0 && (
        <Input
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={tuning.noteMaxLength}
          placeholder={strings.suggestions.notePlaceholder}
          accessibilityLabel={strings.suggestions.notePlaceholder}
        />
      )}
      <Button
        kind="primary"
        label={strings.suggestions.save(picked.length)}
        disabled={picked.length === 0}
        onPress={() => onSave(picked, note, doodles)}
      />
      <View style={styles.row}>
        <Button style={styles.half} label={strings.suggestions.skip} onPress={onSkip} />
        <Button style={styles.half} label={strings.suggestions.notNow} onPress={onNotNow} />
      </View>
      {onIgnore && (
        <Button kind="plain" icon="eyeOff" label={strings.suggestions.ignoreHere} onPress={() => onIgnore(name)} />
      )}
    </Card>
  );
}

/** The set with one more, or without it if it was there. */
export function toggled(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(ids);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** The drawings with one added or changed, or taken away if there is none. */
export function withDoodle(
  doodles: ReadonlyMap<string, string>, key: string, doodle: string | null,
): ReadonlyMap<string, string> {
  const next = new Map(doodles);
  if (doodle) next.set(key, doodle);
  else next.delete(key);
  return next;
}

type TileProps = {
  asset: Pick<FoundAsset, 'assetID' | 'kind' | 'durationMs'>;
  uri?: string;
  selected: boolean;
  missing: boolean;
  label: string;
  onPress: (assetID: string) => void;
};

/**
 * Suggestions are read afresh while a scan or a save runs, as new objects for the same photos.
 * So the asset is compared by the parts a tile uses: add to these if it comes to use more.
 */
function sameTile(a: TileProps, b: TileProps) {
  return (
    a.asset.assetID === b.asset.assetID && a.asset.kind === b.asset.kind &&
    a.asset.durationMs === b.asset.durationMs && a.uri === b.uri && a.selected === b.selected &&
    a.missing === b.missing && a.label === b.label && a.onPress === b.onPress
  );
}

/** There can be hundreds, so one is drawn again only when it changes, not with every tap or letter typed. */
export const Tile = memo(function Tile({
  asset, uri = asset.assetID, selected, missing, label, onPress,
}: TileProps) {
  const theme = useTheme();
  const [large, setLarge] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={label}
        onPress={() => onPress(asset.assetID)}
        onLongPress={() => setLarge(true)}
        delayLongPress={tuning.holdToViewMs}
        accessibilityActions={[{ name: 'viewLarger', label: strings.suggestions.viewLarger }]}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'viewLarger' && setLarge(true)}
        style={[styles.tile, { backgroundColor: theme.raised, borderColor: selected ? theme.sea : theme.line, borderWidth: selected ? 4 : 2 }]}
      >
        <Preview uri={uri} kind={asset.kind} style={StyleSheet.absoluteFill} />
        <View style={styles.check}>
          <PixelFrame fill={selected ? theme.sea : theme.surface} line={theme.line} />
          {selected && <Icon name="check" size={16} color={theme.onSea} />}
        </View>
        <View style={styles.tags}>
          {asset.kind === 'video' && (
            <View style={styles.tag}>
              <Icon name="play" size={16} color="#fff" />
              {asset.durationMs !== null && <T variant="small" color="#fff" maxFontSizeMultiplier={1.3}>{formatDuration(asset.durationMs)}</T>}
            </View>
          )}
          {missing && (
            <View style={styles.tag}>
              <Icon name="pinOff" size={16} color="#fff" />
            </View>
          )}
        </View>
      </Pressable>
      {large && (
        <LargeView uri={uri} kind={asset.kind === 'video' ? 'video' : 'photo'} label={label} onClose={() => setLarge(false)} />
      )}
    </>
  );
}, sameTile);

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  date: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 30 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: {
    width: '31.8%', aspectRatio: 1, overflow: 'hidden',
    // React Native 0.88 gives a stretched item with an aspectRatio in a wrapping row no height,
    // so without this the tiles are invisible.
    alignSelf: 'flex-start',
  },
  check: {
    position: 'absolute', top: 6, right: 6, width: 24, height: 24,
    alignItems: 'center', justifyContent: 'center',
  },
  tags: { position: 'absolute', bottom: 5, left: 5, flexDirection: 'row', gap: 4 },
  tag: {
    flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(36,26,23,0.72)',
    paddingHorizontal: 5, minHeight: 20,
  },
  row: { flexDirection: 'row', gap: space.s },
  half: { flex: 1 },
});
