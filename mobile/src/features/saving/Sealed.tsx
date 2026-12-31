import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { memo, useEffect, useState, type ComponentProps } from 'react';
import { AccessibilityInfo, Alert, FlatList, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Seal } from '@/core/types';
import { MemoryEditor, type Edit } from '@/features/editor/MemoryEditor';
import { useGate } from '@/features/hooks';
import { useSteady } from '@/features/useSteady';
import { gate, placesChanged } from '@/services/app';
import { LockedError, type OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, Icon, paperTheme, PixelDisc, PixelFrame, RoundButton, space, T, useTheme } from '@/ui';
import { formatDistance } from '@/ui/format';
import { DoodleLayer, DoodlePaper } from '@/ui/pixel/DoodleLayer';

import { SealPicker } from './SealPicker';

/**
 * Shown after saving, until Done is tapped, as away from the place this is the one chance to edit: what was just saved, sealed into its place, each with a
 * button to draw and write on it. With one place, a seal can be stamped on it. All of it can also be
 * discarded from here.
 */
export function Sealed({
  placeIDs, memoryIDs, rough, onDone,
}: {
  placeIDs: string[];
  /** What was just saved, in the order it was saved. */
  memoryIDs: string[];
  /** How far off it may be (metres), if the location was a rough one. */
  rough: number | null;
  onDone: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const seal = useSharedValue(still ? 1 : 0);
  // Also draws this again when the app comes back, so a picture whose time is up goes.
  const snapshot = useGate();
  const places = snapshot.places.filter((p) => placeIDs.includes(p.id));
  const open = places.some((p) => p.open);
  const title =
    placeIDs.length > 1
      ? strings.saving.sealedMany(placeIDs.length)
      : strings.saving.sealed(places[0]?.name ?? strings.common.unnamedPlace);
  const body = open ? strings.saving.sealedOpen : strings.saving.sealedBody;
  const warning = rough === null ? null : strings.saving.sealedRough(formatDistance(rough));
  /** The place a seal can be chosen for; not offered when several were saved to at once. */
  const only = placeIDs.length === 1 ? places[0] : undefined;
  const [chosen, setChosen] = useState<Seal | null>(only?.seal ?? null);
  /** What the place had before this screen, to put back on discarding. */
  const [sealBefore] = useState(chosen);
  /** Held here, so an open editor keeps its picture and its work whatever happens behind it. */
  const [editing, setEditing] = useState<OpenMemory | null>(null);
  // They are in the order saved, so if the last one's time is up, all of theirs is.
  const last = memoryIDs[memoryIDs.length - 1];
  const shown = last !== undefined && gate.justSaved(last) !== null;

  function stamp(next: Seal) {
    if (!only) return;
    gate.setSeal(only.id, next);
    setChosen(next);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    if (!still) seal.set(withSequence(withTiming(1.6, { duration: 80 }), withSpring(1)));
  }

  function cantEdit() {
    Alert.alert(strings.look.lockedTitle, strings.memory.lockedNow);
  }

  function edit(id: string) {
    const memory = gate.justSaved(id);
    if (memory) setEditing(memory);
    else cantEdit();
  }

  function store({ note, doodle }: Edit) {
    const memory = editing;
    if (!memory) return;
    setEditing(null);
    if (note === memory.note && doodle === memory.doodle) return;
    try {
      gate.editJustSaved(memory.id, { note, doodle });
      placesChanged();
    } catch (error) {
      if (!(error instanceof LockedError)) throw error;
      cantEdit();
    }
  }

  // The same ones throughout: this is drawn again on every location fix, but not the pictures, the
  // seals or an open editor.
  const on = useSteady({ stamp, edit, store, closeEditor: () => setEditing(null) });

  function discard() {
    // An older place stays, so it shouldn't keep a seal chosen for what is thrown away.
    if (only && chosen !== sealBefore) gate.setSeal(only.id, sealBefore);
    gate.discardJustSaved(memoryIDs);
    placesChanged();
    onDone();
  }

  function askToDiscard() {
    Alert.alert(strings.saving.discardTitle(memoryIDs.length), undefined, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: strings.saving.discard, style: 'destructive', onPress: discard },
    ]);
  }

  useEffect(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    AccessibilityInfo.announceForAccessibility([`${title}. ${body}`, warning].filter(Boolean).join(' '));
    if (!still) seal.set(withDelay(450, withSequence(withSpring(1.15), withSpring(1))));
    // Plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sealStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, seal.get()),
    transform: [{ scale: seal.get() }],
  }));

  /** One thing saved, with its button beside it. Nothing once it may no longer be shown. */
  function saved(id: string, n?: number) {
    const memory = gate.justSaved(id);
    return memory && <SavedCard memory={memory} n={n} chosen={chosen} stampStyle={sealStyle} onEdit={on.edit} />;
  }

  return (
    <>
      <ScrollView
        style={{ alignSelf: 'stretch', backgroundColor: theme.background }}
        contentContainerStyle={[styles.fill, { paddingTop: insets.top + space.l, paddingBottom: insets.bottom + space.l }]}
      >
        {!shown ? (
          <Animated.View style={[styles.seal, sealStyle]}><SealMark chosen={chosen} size={84} icon={48} /></Animated.View>
        ) : memoryIDs.length === 1 ? (
          <View style={styles.stage}>{saved(memoryIDs[0]!)}</View>
        ) : (
          <FlatList
            horizontal
            data={memoryIDs}
            keyExtractor={(id) => id}
            renderItem={({ item, index }) => saved(item, index + 1)}
            extraData={snapshot}
            // There can be hundreds.
            initialNumToRender={2}
            windowSize={5}
            style={styles.list}
          />
        )}
        <Animated.View
          entering={still ? undefined : FadeIn.delay(600)}
          style={{ gap: space.s, padding: space.l }}
        >
          <T variant="heading" center>{title}</T>
          <T dim center>{body}</T>
          {!open && shown && <T dim center>{strings.saving.editNow}</T>}
          {warning && <T variant="small" center>{warning}</T>}
        </Animated.View>
        <View style={{ alignItems: 'center', gap: space.m }}>
          {only && (
            <View style={{ alignItems: 'center', gap: space.s }}>
              <T variant="small" dim center>{strings.seal.choose}</T>
              <SealPicker chosen={chosen} onPick={on.stamp} />
            </View>
          )}
          <View style={styles.buttons}>
            <Button kind="danger" icon="trash" label={strings.saving.discard} onPress={askToDiscard} />
            <Button kind="primary" label={strings.common.done} onPress={onDone} />
          </View>
        </View>
      </ScrollView>
      {editing && (
        <MemoryEditor memory={editing} onDone={on.store} onCancel={on.closeEditor} />
      )}
    </>
  );
}

function SealMark({ chosen, size, icon }: { chosen: Seal | null; size: number; icon: number }) {
  const theme = useTheme();
  return (
    <>
      <PixelDisc size={size} fill={theme.glow} line={theme.line} shade={theme.glowShade} />
      <Icon name={chosen ? `seal-${chosen}` : 'lock'} tone="cream" size={icon} color={theme.onGlow} />
    </>
  );
}

type SavedProps = {
  memory: OpenMemory;
  /** Which one it is, if there are several. */
  n?: number;
  chosen: Seal | null;
  stampStyle: ComponentProps<typeof Animated.View>['style'];
  onEdit: (id: string) => void;
};

/** A memory is read afresh each time, as a new object, so it is compared by what is in it. */
function sameSaved(a: SavedProps, b: SavedProps) {
  return (
    a.n === b.n && a.chosen === b.chosen && a.stampStyle === b.stampStyle && a.onEdit === b.onEdit &&
    (Object.keys(a.memory) as (keyof OpenMemory)[]).every((key) => a.memory[key] === b.memory[key])
  );
}

const SavedCard = memo(function SavedCard({ memory, n, chosen, stampStyle, onEdit }: SavedProps) {
  const theme = useTheme();
  return (
    <View style={styles.saved}>
      <View testID="saved-picture" style={styles.card}>
        <PixelFrame fill={theme.surface} line={theme.line} />
        <Picture memory={memory} />
        <Animated.View style={[styles.stamp, stampStyle]}><SealMark chosen={chosen} size={64} icon={32} /></Animated.View>
      </View>
      <RoundButton icon="pencil" label={strings.doodle.edit(memory.kind, n)} onPress={() => onEdit(memory.id)} />
    </View>
  );
}, sameSaved);

/** The photo, the video's still or the note's words, with what was added on top. */
function Picture({ memory }: { memory: OpenMemory }) {
  const theme = useTheme();
  if (memory.kind === 'note') {
    // As it looks when opened: the words, and the drawing on its own slip under them.
    return (
      <View style={[styles.picture, { backgroundColor: paperTheme.surface, padding: space.s }]}>
        <T color={paperTheme.text} center numberOfLines={4} maxFontSizeMultiplier={1.4}>{memory.note}</T>
        <DoodlePaper doodle={memory.doodle} style={styles.paper} />
      </View>
    );
  }
  const uri = memory.thumbnailUri ?? (memory.kind === 'photo' ? memory.mediaUri : null);
  return (
    <View
      style={styles.picture}
      accessible
      accessibilityRole="image"
      accessibilityLabel={memory.kind === 'video' ? strings.look.video : strings.look.photo}
    >
      {uri ? (
        <Image source={uri} style={StyleSheet.absoluteFill} contentFit="contain" />
      ) : (
        <Icon name={memory.kind === 'video' ? 'video' : 'photo'} size={48} color={theme.secondary} />
      )}
      <DoodleLayer doodle={memory.doodle} fit="contain" />
      {memory.kind === 'video' && (
        <View style={styles.play}>
          <PixelFrame fill={theme.surface} line={theme.line} />
          <Icon name="play" size={24} />
        </View>
      )}
    </View>
  );
}

/** How far the seal hangs over the picture's corner. */
const OVERHANG = 12;

const styles = StyleSheet.create({
  fill: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  stage: { alignSelf: 'stretch', alignItems: 'center' },
  // Wraps with very large text.
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.m, paddingHorizontal: space.l },
  list: { alignSelf: 'stretch', flexGrow: 0 },
  // Room for the seal, which the list would otherwise cut off.
  saved: { flexDirection: 'row', alignItems: 'center', gap: space.s, padding: space.m },
  card: { width: 200, height: 250, padding: 10 },
  picture: { flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: space.s },
  paper: { width: 96 },
  play: { position: 'absolute', right: 4, bottom: 4, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  stamp: {
    position: 'absolute', left: -OVERHANG, bottom: -OVERHANG, width: 64, height: 64,
    alignItems: 'center', justifyContent: 'center',
  },
  seal: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
});
