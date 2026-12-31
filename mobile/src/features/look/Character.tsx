import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay,
  withRepeat, withSequence, withTiming, type SharedValue,
} from 'react-native-reanimated';

import type { Avatar as Looks } from '@/core/avatar';
import { strings } from '@/strings';
import { darkTheme, PixelFrame, space, T } from '@/ui';
import { BODY, BODY_POSES, PixelBody, type BodyPose } from '@/ui/pixel/PixelBody';

/** Room for each, with their name, when several stand side by side. */
export const CHARACTER_WIDTH = 92;
/** A wave is this many swings of the arm, then rest. */
const SWINGS = 6;
const SWING_MS = 200;
const BOB_MS = 700;
const HOP_MS = 140;

/**
 * A friend as a little pixel person, beside what they left once its orb is opened. It waves on
 * coming into view, then bobs. Tapping it makes it hop, and opens the memory. While `crouching`
 * its knees are bent, as before and after its jump out of the orb.
 */
export function Character({
  name, avatar, inView, crouching, onOpen,
}: {
  name: string;
  avatar: Looks;
  inView: SharedValue<boolean>;
  crouching: SharedValue<boolean>;
  onOpen: () => void;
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
    if (still) return onOpen();
    hop.set(withSequence(withTiming(-12, { duration: HOP_MS }), withTiming(0, { duration: HOP_MS })));
    // After landing, so the hop is seen.
    opening.current = setTimeout(onOpen, 2 * HOP_MS);
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.look.character(name)}
      accessibilityHint={strings.look.characterHint}
      onPress={press}
      style={styles.target}
    >
      <Animated.View style={[BODY, moving]}>
        {BODY_POSES.map((pose) => (
          <Pose key={pose} pose={pose} avatar={avatar} wave={wave} crouching={crouching} />
        ))}
      </Animated.View>
      <View style={styles.tag}>
        <PixelFrame fill={darkTheme.surface} line={darkTheme.line} />
        <T variant="label" center color={darkTheme.text} numberOfLines={1} maxFontSizeMultiplier={1.4}>{name}</T>
      </View>
    </Pressable>
  );
}

/** Every pose is drawn once and only one shows, so a wave redraws nothing. */
function Pose({
  pose, avatar, wave, crouching,
}: { pose: BodyPose; avatar: Looks; wave: SharedValue<number>; crouching: SharedValue<boolean> }) {
  const style = useAnimatedStyle(() => {
    const swing = wave.get();
    const arm = swing >= SWINGS ? 'rest' : Math.floor(swing) % 2 === 0 ? 'waveOut' : 'waveIn';
    const shown = crouching.get() ? 'crouch' : arm;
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
  pose: { position: 'absolute', left: 0, top: 0 },
  tag: { paddingHorizontal: space.s, paddingVertical: space.xs },
});
