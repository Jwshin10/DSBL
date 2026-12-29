import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay,
  withRepeat, withSequence, withTiming, type SharedValue,
} from 'react-native-reanimated';

import type { Avatar as Looks } from '@/core/avatar';
import { strings } from '@/strings';
import { Avatar, darkTheme, PixelFrame, space, T } from '@/ui';
import { BODY, BODY_POSES, PixelBody, type BodyPose } from '@/ui/pixel/PixelBody';

/** Room for each, with their name, when several stand side by side. */
export const CHARACTER_WIDTH = 92;
const HEAD = 36;
/** A wave is this many swings of the arm, then rest. */
const SWINGS = 6;
const SWING_MS = 200;
const BOB_MS = 700;
const HOP_MS = 140;

/**
 * A friend as a little pixel person: what they left is theirs to show. It waves on coming into
 * view, then bobs. Tapping it makes it hop, and opens the memory if there is something to open.
 */
export function Character({
  name, avatar, inView, onOpen,
}: {
  name: string;
  avatar: Looks;
  inView: SharedValue<boolean>;
  /** Null while the memory above is still an orb. */
  onOpen: (() => void) | null;
}) {
  const still = useReducedMotion();
  /** Swings made so far. At `SWINGS` the arm is down. */
  const wave = useSharedValue(SWINGS);
  const bob = useSharedValue(0);
  const hop = useSharedValue(0);
  const opening = useRef<ReturnType<typeof setTimeout>>(undefined);

  useAnimatedReaction(
    () => inView.get(),
    (now, before) => {
      if (still || !now || before || (before !== null && wave.get() < SWINGS)) return;
      wave.set(0);
      wave.set(withTiming(SWINGS, { duration: SWINGS * SWING_MS, easing: Easing.linear }));
    },
  );
  useEffect(() => {
    if (still) return;
    // In steps, as anything in between would blur the pixels.
    const to = (value: number) => withDelay(BOB_MS, withTiming(value, { duration: 0 }));
    bob.set(withRepeat(withSequence(to(2), to(0)), -1));
  }, [bob, still]);
  useEffect(() => () => clearTimeout(opening.current), []);

  const moving = useAnimatedStyle(() => ({ transform: [{ translateY: bob.get() + hop.get() }] }));

  function press() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    clearTimeout(opening.current);
    if (still) return onOpen?.();
    hop.set(withSequence(withTiming(-12, { duration: HOP_MS }), withTiming(0, { duration: HOP_MS })));
    // After landing, so the hop is seen.
    if (onOpen) opening.current = setTimeout(onOpen, 2 * HOP_MS);
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.look.character(name)}
      accessibilityHint={onOpen ? strings.look.characterHint : undefined}
      onPress={press}
      style={styles.target}
    >
      <Animated.View style={[BODY, moving]}>
        <View style={styles.head}>
          <Avatar avatar={avatar} size={HEAD} />
        </View>
        {BODY_POSES.map((pose) => <Pose key={pose} pose={pose} avatar={avatar} wave={wave} />)}
      </Animated.View>
      <View style={styles.tag}>
        <PixelFrame fill={darkTheme.surface} line={darkTheme.line} />
        <T variant="label" center color={darkTheme.text} numberOfLines={1} maxFontSizeMultiplier={1.4}>{name}</T>
      </View>
    </Pressable>
  );
}

/** Every pose is drawn once and only one shows, so a wave redraws nothing. */
function Pose({ pose, avatar, wave }: { pose: BodyPose; avatar: Looks; wave: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const swing = wave.get();
    const shown = swing >= SWINGS ? 'rest' : Math.floor(swing) % 2 === 0 ? 'waveOut' : 'waveIn';
    return { opacity: shown === pose ? 1 : 0 };
  });
  return (
    <Animated.View style={[styles.pose, style]}>
      <PixelBody avatar={avatar} pose={pose} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  target: { alignSelf: 'center', alignItems: 'center', minWidth: 48, maxWidth: CHARACTER_WIDTH - space.xs },
  head: { position: 'absolute', top: 0, left: (BODY.width - HEAD) / 2 },
  pose: { position: 'absolute', left: 0, top: 0 },
  tag: { paddingHorizontal: space.s, paddingVertical: space.xs },
});
