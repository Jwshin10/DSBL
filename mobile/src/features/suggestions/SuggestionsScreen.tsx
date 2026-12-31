import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Moment } from '@/core/moments';
import type { FoundAsset } from '@/core/types';
import { useAppActive, useAreaName, useData, useScreenReader } from '@/features/hooks';
import { draftFromAsset, type Draft } from '@/features/saving/drafts';
import { SaveFlow, type SaveOutcome } from '@/features/saving/SaveFlow';
import { WhenStep } from '@/features/saving/WhenStep';
import { isScanning, photos, scan, settings, suggestions } from '@/services/app';
import { openPhoneSettings } from '@/services/native/system';
import type { PhotoAccess } from '@/services/ports';
import { strings } from '@/strings';
import { Button, Card, Message, PixelFrame, space, T, useTheme } from '@/ui';

import { MomentCard } from './MomentCard';
import { ignoreAround, putOff, skipMoment, skippedOftenAt, useMoments } from './moments';

const UNDO_FOR = 6000;

export function SuggestionsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const active = useAppActive();
  const moments = useMoments();
  const scanning = useData(isScanning);
  const skippedAt = useData(() => settings.get('skippedAt'));
  const [access, setAccess] = useState<PhotoAccess | null>(null);
  const [saving, setSaving] = useState<{ moment: Moment; drafts: Draft[] } | null>(null);
  const [dating, setDating] = useState<Moment | null>(null);
  /** Corrected capture times, by asset. Applied when saving. */
  const [shifts, setShifts] = useState<Record<string, number>>({});
  const [undo, setUndo] = useState<{ moment: Moment; putOff: boolean; run: () => void } | null>(null);

  // Access can change in iPhone Settings while the app is away.
  useEffect(() => {
    if (active) void photos.access().then(setAccess);
  }, [active]);

  const screenReader = useScreenReader();
  // VoiceOver takes longer to reach Undo, so there it stays until the next skip or "Ask later".
  useEffect(() => {
    if (!undo || screenReader) return;
    const timer = setTimeout(() => setUndo(null), UNDO_FOR);
    return () => clearTimeout(timer);
  }, [undo, screenReader]);

  function skip(moment: Moment) {
    setUndo({ moment, putOff: false, run: skipMoment(moment) });
  }

  function askLater(moment: Moment) {
    setUndo({ moment, putOff: true, run: putOff(moment) });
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

  function save(moment: Moment, chosen: FoundAsset[]) {
    const drafts = chosen.map((a) => draftFromAsset({ ...a, capturedAt: shifts[a.assetID] ?? a.capturedAt }));
    setSaving({ moment, drafts });
  }

  const finished = useRef<(outcome: SaveOutcome) => void>(() => undefined);
  useEffect(() => {
    finished.current = ({ saved, skipped, left }) => {
      if (!saving) return;
      // Saving some answers the rest of the moment too. Anything that failed stays for later.
      const answered = saved.length === 0 ? skipped : saving.moment.assets.map((a) => a.assetID);
      const pending = new Set(suggestions.pending().map((a) => a.assetID));
      suggestions.skip(answered.filter((id) => pending.has(id) && !left.includes(id)));
      setSaving(null);
    };
  });
  const onFinish = useCallback((outcome: SaveOutcome) => finished.current(outcome), []);

  async function askForPhotos() {
    const next = await photos.requestAccess();
    setAccess(next);
    if (settings.get('lookBackFrom') === null) router.push('/onboarding?step=photos');
    else scan();
  }

  const chosen = useData(() => settings.get('lookBackFrom') !== null);
  const busy = scanning && moments.length > 0;
  const header = (access === 'limited' || busy) && (
    <View style={{ gap: space.m }}>
      {access === 'limited' && (
        <Card>
          <T dim>{strings.suggestions.limited}</T>
          <Button label={strings.suggestions.shareMore} onPress={() => void photos.shareMore().then(scan)} />
        </Card>
      )}
      {busy && (
        <View style={styles.scanning}>
          <ActivityIndicator />
          <T dim variant="small">{strings.suggestions.scanning}</T>
        </View>
      )}
    </View>
  );

  function emptyState() {
    if (access === null) return null;
    if (access === 'undetermined') {
      return (
        <Message title={strings.suggestions.askTitle} body={strings.suggestions.askBody}>
          <Button kind="primary" label={strings.onboarding.allowPhotos} onPress={() => void askForPhotos()} />
          <Button label={strings.add.fromPhotos} onPress={() => router.push('/add')} />
        </Message>
      );
    }
    if (access === 'denied') {
      return (
        <Message title={strings.suggestions.deniedTitle} body={strings.suggestions.deniedBody}>
          <Button kind="primary" label={strings.add.fromPhotos} onPress={() => router.push('/add')} />
          <Button label={strings.common.openSettings} onPress={openPhoneSettings} />
        </Message>
      );
    }
    // Photos was allowed in iPhone Settings, so nobody has asked how far back to look.
    if (!chosen) {
      return (
        <Message title={strings.onboarding.lookBackTitle} body={strings.suggestions.lookBackBody}>
          <Button kind="primary" label={strings.suggestions.chooseLookBack} onPress={() => router.push('/onboarding?step=photos')} />
          <Button label={strings.add.fromPhotos} onPress={() => router.push('/add')} />
        </Message>
      );
    }
    if (scanning) {
      return (
        <Message title={strings.suggestions.scanning}>
          <ActivityIndicator size="large" />
        </Message>
      );
    }
    return (
      <Message title={strings.suggestions.empty} body={strings.suggestions.emptyBody}>
        <Button label={strings.add.fromPhotos} onPress={() => router.push('/add')} />
      </Message>
    );
  }

  const canSuggest = access === 'full' || access === 'limited';
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <FlatList
        data={canSuggest ? moments : []}
        keyExtractor={(m) => m.key}
        contentContainerStyle={{ padding: space.m, paddingBottom: insets.bottom + 90, gap: space.m }}
        ListHeaderComponent={header || undefined}
        ListEmptyComponent={emptyState() ?? undefined}
        initialNumToRender={3}
        windowSize={5}
        renderItem={({ item }) => (
          <MomentCard
            moment={
              shifts[item.key] === undefined ? item : { ...item, startsAt: shifts[item.key]! }
            }
            onSave={(chosen) => save(item, chosen)}
            onSkip={() => skip(item)}
            onNotNow={() => askLater(item)}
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
          message={undo.putOff ? strings.suggestions.putOff : strings.suggestions.skipped}
          offerIgnore={!undo.putOff && skippedOftenAt(undo.moment.coordinate, skippedAt)}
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
  moment, message, offerIgnore, onIgnore, onUndo,
}: {
  moment: Moment;
  message: string;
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
      style={[styles.undo, { bottom: insets.bottom + space.m, }]}
    >
      <PixelFrame corner="large" fill={theme.surface} line={theme.line} />
      <T style={{ flexGrow: 1, flexShrink: 1 }}>{message}</T>
      {offerIgnore && (
        <Button kind="plain" label={strings.suggestions.ignoreHere} onPress={() => onIgnore(name)} />
      )}
      <Button kind="plain" label={strings.common.undo} onPress={onUndo} />
    </View>
  );
}

const styles = StyleSheet.create({
  scanning: { flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'center' },
  undo: {
    position: 'absolute', left: space.m, right: space.m,
    paddingLeft: space.m, paddingVertical: space.xs, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
  },
});
