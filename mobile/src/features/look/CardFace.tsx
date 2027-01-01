import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, ZoomIn,
} from 'react-native-reanimated';

import type { Avatar } from '@/core/avatar';
import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { darkTheme, Icon, paperTheme, PixelFrame, space, T } from '@/ui';
import { AVATAR_ORB, AvatarOrb, ORB, ORB_LIGHT, PixelLight, PixelOrb } from '@/ui/pixel/PixelOrb';

import { LANDING_MS } from './jump';

export const CARD = { width: 156, height: 208 };
const NOTE_PADDING = 14;
/** The body text's line height, and how far the card lets it grow. */
const NOTE_LINE = 23;
const NOTE_GROWS = 1.4;
/** Wider than the card, so long names fit. */
const LABEL_WIDTH = CARD.width + 48;

/** What floats where a memory is: an orb that only says whose it is, then the memory's card. */
export function CardFace({
  memory, owner, avatar, revealed, onReveal, onOpen,
}: {
  memory: OpenMemory;
  owner: string;
  /** What they look like. Null for someone without an account. */
  avatar: Avatar | null;
  revealed: boolean;
  onReveal: () => void;
  onOpen: () => void;
}) {
  const still = useReducedMotion();
  if (!revealed) {
    return (
      <Orb
        owner={owner}
        avatar={avatar}
        label={strings.look.orb(owner)}
        hint={strings.look.orbHint}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onReveal();
        }}
      />
    );
  }
  // A friend who jumps out of the orb lands first.
  return <OpenCard memory={memory} wait={memory.from && avatar && !still ? LANDING_MS : 0} onOpen={onOpen} />;
}

/** The memory's card. It unfolds after `wait`, and can't be tapped before then. */
function OpenCard({ memory, wait, onOpen }: { memory: OpenMemory; wait: number; onOpen: () => void }) {
  // As it was when the card appeared, which is when it starts to unfold.
  const [delay] = useState(wait);
  const [waiting, setWaiting] = useState(delay > 0);
  useEffect(() => {
    if (delay === 0) return;
    const timer = setTimeout(() => setWaiting(false), delay);
    return () => clearTimeout(timer);
  }, [delay]);
  const { fontScale } = useWindowDimensions();
  // Only whole lines, so a long note ends in "…" rather than being cut off.
  const lines = Math.floor((CARD.height - NOTE_PADDING * 2) / (NOTE_LINE * Math.min(fontScale, NOTE_GROWS)));
  const label = { photo: strings.look.photo, video: strings.look.video, note: strings.look.note }[memory.kind];
  return (
    <Animated.View
      entering={ZoomIn.delay(delay).duration(320)}
      pointerEvents={waiting ? 'none' : 'auto'}
      accessibilityElementsHidden={waiting}
      style={styles.card}
    >
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onOpen} style={{ flex: 1 }}>
        {/* A printed photo, with a wider edge at the bottom, or a slip of paper. */}
        <PixelFrame fill={paperTheme.surface} line={paperTheme.line} />
        {memory.kind === 'note' ? (
          <View style={styles.note}>
            <T color={paperTheme.text} numberOfLines={lines} maxFontSizeMultiplier={NOTE_GROWS}>{memory.note}</T>
          </View>
        ) : (
          <View style={styles.picture}>
            {memory.thumbnailUri ? (
              <Image source={memory.thumbnailUri} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <Icon name="photo" size={48} color={paperTheme.text} />
            )}
            {memory.kind === 'video' && (
              <View style={styles.play}>
                <PixelFrame fill={paperTheme.surface} line={paperTheme.line} />
                <Icon name="play" size={24} color={paperTheme.text} />
              </View>
            )}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** Too far away to open. It glows dimmer the further away it is, and says how far to go. */
export function LockedOrb({
  owner, togo, checking, light,
}: { owner: string; togo: string | null; checking?: boolean; light: number }) {
  const [line, label] = checking
    ? [strings.look.checking, strings.look.checkingOrb(owner)]
    : togo === null
      ? [strings.look.fetching, strings.look.orb(owner)]
      : [strings.look.closer(togo), strings.look.lockedOrb(owner, togo)];
  return (
    <Orb
      owner={owner}
      line={line}
      light={light}
      label={label}
      onPress={() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)}
    />
  );
}

function Orb({
  owner, avatar, line, light = 1, label, hint, onPress,
}: { owner: string; avatar?: Avatar | null; line?: string; light?: number; label: string; hint?: string; onPress: () => void }) {
  const breath = useSharedValue(0);
  useEffect(() => {
    // Stays still with Reduce Motion on.
    breath.set(withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.ease) }), -1, true));
  }, [breath]);
  // Only brighter and dimmer: growing would blur the pixels.
  const halo = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * breath.get() }));
  const dimmed = useAnimatedStyle(() => ({ opacity: withTiming(light, { duration: 700 }) }));
  return (
    <Animated.View exiting={FadeOut.duration(200)} style={styles.orbBox}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        onPress={onPress}
        style={styles.orbTarget}
      >
        <Animated.View style={[styles.orbTarget, dimmed]}>
          <Animated.View style={[styles.halo, halo]}>
            <PixelLight />
          </Animated.View>
          {avatar ? <AvatarOrb avatar={avatar} /> : <PixelOrb />}
        </Animated.View>
        <View style={[styles.labels, { top: (ORB_LIGHT + (avatar ? AVATAR_ORB : ORB)) / 2 + 8 }]}>
          {/* Dark behind the words, so they read against a bright sky or a pale wall. */}
          <View style={styles.tag}>
            <PixelFrame fill={darkTheme.surface} line={darkTheme.line} />
            <T variant="label" center color={darkTheme.text} numberOfLines={1} maxFontSizeMultiplier={1.4}>
              {owner}
            </T>
            {line && (
              <T variant="small" center color={darkTheme.text} numberOfLines={2} maxFontSizeMultiplier={1.4}>
                {line}
              </T>
            )}
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { ...CARD, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  picture: {
    flex: 1, margin: 10, marginBottom: 32, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    backgroundColor: paperTheme.raised, borderWidth: 2, borderColor: paperTheme.line,
  },
  note: { flex: 1, padding: NOTE_PADDING, justifyContent: 'center', alignItems: 'center' },
  play: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  orbBox: { ...CARD, alignItems: 'center', justifyContent: 'center' },
  orbTarget: { width: ORB_LIGHT, height: ORB_LIGHT, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', left: 0, top: 0 },
  labels: { position: 'absolute', width: LABEL_WIDTH, left: (ORB_LIGHT - LABEL_WIDTH) / 2 },
  tag: { alignSelf: 'center', paddingHorizontal: space.s, paddingVertical: space.xs },
});
