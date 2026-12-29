import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { Seal } from '@/core/types';
import { gate } from '@/services/app';
import { strings } from '@/strings';
import { Button, Icon, PixelDisc, PixelFrame, space, T, useTheme } from '@/ui';
import { formatDistance } from '@/ui/format';

import { SealPicker } from './SealPicker';

const SHOWN = 2600;
/** Long enough to read the warning too. */
const SHOWN_ROUGH = 7000;

/**
 * Shown for a moment after saving: the memory closes into its place. With one place, a seal can be
 * stamped on it; once the seals are touched, or with VoiceOver on, it waits to be closed.
 */
export function Sealed({
  placeIDs, rough, onDone,
}: {
  placeIDs: string[];
  /** How far off it may be (metres), if the location was a rough one. */
  rough: number | null;
  onDone: () => void;
}) {
  const theme = useTheme();
  const still = useReducedMotion();
  const card = useSharedValue(still ? 0 : 1);
  const seal = useSharedValue(still ? 1 : 0);
  const places = gate.getSnapshot().places.filter((p) => placeIDs.includes(p.id));
  const title =
    placeIDs.length > 1
      ? strings.saving.sealedMany(placeIDs.length)
      : strings.saving.sealed(places[0]?.name ?? strings.common.unnamedPlace);
  const body = places.some((p) => p.open) ? strings.saving.sealedOpen : strings.saving.sealedBody;
  const warning = rough === null ? null : strings.saving.sealedRough(formatDistance(rough));
  /** The place a seal can be chosen for; not offered when several were saved to at once. */
  const only = placeIDs.length === 1 ? places[0] : undefined;
  const [chosen, setChosen] = useState<Seal | null>(only?.seal ?? null);
  const [waiting, setWaiting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function wait() {
    clearTimeout(timer.current);
    setWaiting(true);
  }

  function stamp(next: Seal) {
    if (!only) return;
    wait();
    gate.setSeal(only.id, next);
    setChosen(next);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    if (!still) seal.set(withSequence(withTiming(1.6, { duration: 80 }), withSpring(1)));
  }

  useEffect(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    AccessibilityInfo.announceForAccessibility([`${title}. ${body}`, warning].filter(Boolean).join(' '));
    if (!still) {
      card.set(withTiming(0, { duration: 650 }));
      seal.set(withDelay(450, withSequence(withSpring(1.15), withSpring(1))));
    }
    timer.current = setTimeout(onDone, warning ? SHOWN_ROUGH : SHOWN);
    let current = true;
    // VoiceOver needs longer than this to reach the seals.
    if (only) void AccessibilityInfo.isScreenReaderEnabled().then((on) => current && on && wait());
    return () => {
      current = false;
      clearTimeout(timer.current);
    };
    // Plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: card.get(),
    transform: [{ translateY: (1 - card.get()) * 70 }, { scale: 0.15 + card.get() * 0.85 }],
  }));
  const sealStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, seal.get()),
    transform: [{ scale: seal.get() }],
  }));

  return (
    <ScrollView style={{ alignSelf: 'stretch', backgroundColor: theme.background }} contentContainerStyle={styles.fill}>
      {/* Behind everything, so a tap anywhere but on the seals closes. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.common.done}
        onPress={onDone}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.stage}>
        <Animated.View style={[styles.card, cardStyle]}>
          <PixelFrame fill={theme.surface} line={theme.line} />
          <Icon name="photo" size={112} />
        </Animated.View>
        <Animated.View style={[styles.seal, sealStyle]}>
          <PixelDisc size={84} fill={theme.glow} line={theme.line} shade={theme.glowShade} />
          <Icon name={chosen ? `seal-${chosen}` : 'lock'} tone="cream" size={48} color={theme.onGlow} />
        </Animated.View>
      </View>
      <Animated.View
        pointerEvents="none"
        entering={still ? undefined : FadeIn.delay(600)}
        style={{ gap: space.s, padding: space.l }}
      >
        <T variant="heading" center>{title}</T>
        <T dim center>{body}</T>
        {warning && <T variant="small" center>{warning}</T>}
      </Animated.View>
      {only && (
        <View onTouchStart={wait} style={{ alignItems: 'center', gap: space.s }}>
          <T variant="small" dim center>{strings.seal.choose}</T>
          <SealPicker chosen={chosen} onPick={stamp} />
          {waiting && <Button kind="primary" label={strings.common.done} onPress={onDone} />}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: space.l },
  stage: { width: 200, height: 240, alignItems: 'center', justifyContent: 'center' },
  card: { position: 'absolute', width: 150, height: 190, alignItems: 'center', paddingTop: 20 },
  seal: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center', marginTop: 90 },
});
