import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Alert, FlatList, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Moment } from '@/core/moments';
import type { FoundAsset } from '@/core/types';
import { useAreaName, useData } from '@/features/hooks';
import { draftFromAsset, type Draft } from '@/features/saving/drafts';
import { SaveFlow, type SaveOutcome } from '@/features/saving/SaveFlow';
import { WhenStep } from '@/features/saving/WhenStep';
import { settings, suggestions } from '@/services/app';
import { strings } from '@/strings';
import { Button, radius, space, T, useTheme } from '@/ui';

import { MomentCard } from './MomentCard';
import { ignoreAround, putOff, skipMoment, skippedOftenAt } from './moments';

const UNDO_FOR = 6000;

/** Moments to answer: save some, skip, or leave for later. */
export function MomentList({
  moments, preselect = false, header, footer, empty,
}: {
  moments: Moment[];
  /** Start each moment with a few photos chosen. */
  preselect?: boolean;
  header?: ReactNode;
  footer?: ReactNode;
  empty?: ReactElement;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const skippedAt = useData(() => settings.get('skippedAt'));
  const [saving, setSaving] = useState<{ moment: Moment; drafts: Draft[] } | null>(null);
  const [dating, setDating] = useState<Moment | null>(null);
  /** Corrected capture times, by asset. Applied when saving. */
  const [shifts, setShifts] = useState<Record<string, number>>({});
  const [undo, setUndo] = useState<{ moment: Moment; run: () => void } | null>(null);

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_FOR);
    return () => clearTimeout(timer);
  }, [undo]);

  function skip(moment: Moment) {
    setUndo({ moment, run: skipMoment(moment) });
  }

  function ignore(moment: Moment, name: string | null) {
    Alert.alert(strings.suggestions.ignoreOffer(name ?? strings.common.unnamedPlace), undefined, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.suggestions.ignoreHere,
        onPress: () => moment.coordinate && ignoreAround(moment.coordinate, name),
      },
    ]);
  }

  function save(moment: Moment, chosen: FoundAsset[], note: string) {
    const drafts = chosen.map((a) =>
      draftFromAsset({ ...a, capturedAt: shifts[a.assetID] ?? a.capturedAt }, note),
    );
    setSaving({ moment, drafts });
  }

  const finished = useRef<(outcome: SaveOutcome) => void>(() => undefined);
  useEffect(() => {
    finished.current = ({ saved, skipped, left }) => {
      if (!saving) return;
      // Saving some answers the rest of the moment too. Anything that failed stays for later.
      const answered = saved.length === 0 ? skipped : saving.moment.assets.map((a) => a.assetID);
      suggestions.skipRest(answered.filter((id) => !left.includes(id)));
      setSaving(null);
    };
  });
  const onFinish = useCallback((outcome: SaveOutcome) => finished.current(outcome), []);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <FlatList
        data={moments}
        keyExtractor={(m) => m.key}
        contentContainerStyle={{ padding: space.m, paddingBottom: insets.bottom + 90, gap: space.m }}
        ListHeaderComponent={header ? <>{header}</> : undefined}
        ListFooterComponent={footer ? <>{footer}</> : undefined}
        ListEmptyComponent={empty}
        initialNumToRender={3}
        windowSize={5}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        renderItem={({ item }) => (
          <MomentCard
            preselect={preselect}
            moment={
              shifts[item.key] === undefined ? item : { ...item, startsAt: shifts[item.key]! }
            }
            onSave={(chosen, note) => save(item, chosen, note)}
            onSkip={() => skip(item)}
            onNotNow={() => putOff(item.assets)}
            onIgnore={
              skippedOftenAt(item.coordinate, skippedAt) ? (name) => ignore(item, name) : undefined
            }
            onChangeDate={() => setDating(item)}
          />
        )}
      />

      {undo && (
        <Undo
          moment={undo.moment}
          offerIgnore={skippedOftenAt(undo.moment.coordinate, skippedAt)}
          onIgnore={(name) => ignore(undo.moment, name)}
          onUndo={() => {
            undo.run();
            setUndo(null);
          }}
        />
      )}
      {saving && <SaveFlow drafts={saving.drafts} onFinish={onFinish} onCancel={() => setSaving(null)} />}
      <Modal visible={dating !== null} animationType="slide" onRequestClose={() => setDating(null)}>
        {dating && (
          <WhenStep
            body={dating.assets.length > 1 ? strings.when.change : ''}
            initial={shifts[dating.key] ?? dating.startsAt}
            onPick={(at) => {
              // Photos keep their spacing. Undated ones all get the new date.
              const first = dating.startsAt;
              setShifts((s) => ({
                ...s,
                ...Object.fromEntries(
                  dating.assets.map((a) => [
                    a.assetID,
                    first === null || a.capturedAt === null ? at : at + (a.capturedAt - first),
                  ]),
                ),
              }));
              setDating(null);
            }}
            onClose={() => setDating(null)}
          />
        )}
      </Modal>
    </View>
  );
}

function Undo({
  moment, offerIgnore, onIgnore, onUndo,
}: {
  moment: Moment;
  offerIgnore: boolean;
  onIgnore: (name: string | null) => void;
  onUndo: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const name = useAreaName(moment.coordinate);
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.undo, { bottom: insets.bottom + space.m, backgroundColor: theme.raised }]}
    >
      <T style={{ flexGrow: 1 }}>{strings.suggestions.skipped}</T>
      {offerIgnore && (
        <Button kind="plain" label={strings.suggestions.ignoreHere} onPress={() => onIgnore(name)} />
      )}
      <Button kind="plain" label={strings.common.undo} onPress={onUndo} />
    </View>
  );
}

const styles = StyleSheet.create({
  undo: {
    position: 'absolute', left: space.m, right: space.m, borderRadius: radius.m,
    paddingLeft: space.m, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
  },
});
