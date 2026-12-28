import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, {
  Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay,
  withTiming, type SharedValue,
} from 'react-native-reanimated';

import { Icon, PixelDisc, space, T, useTheme } from '@/ui';

/** The one moment that gets a real animation: a place opens because the user came back. */
export function ReturnOverlay({ title, name, onDone }: { title: string; name: string; onDone: () => void }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const progress = useSharedValue(still ? 1 : 0);

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    AccessibilityInfo.announceForAccessibility(`${title}. ${name}`);
    if (!still) progress.set(withTiming(1, { duration: 1800, easing: Easing.out(Easing.cubic) }));
    const timer = setTimeout(onDone, 2600);
    return () => clearTimeout(timer);
    // Plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      pointerEvents="none"
      entering={FadeIn.duration(250)}
      exiting={FadeOut.duration(500)}
      style={[styles.fill, { backgroundColor: theme.dark ? 'rgba(36,26,23,0.86)' : 'rgba(246,234,215,0.88)' }]}
    >
      <View style={styles.center}>
        {!still && [0, 1, 2].map((i) => <Ring key={i} index={i} progress={progress} color={theme.glow} />)}
        {SPARKLES.map((spot, i) => <Sparkle key={i} index={i} progress={progress} {...spot} />)}
        <Badge progress={progress} />
      </View>
      <View style={{ gap: space.xs, padding: space.l }}>
        <T variant="title" center>{title}</T>
        <T variant="heading" dim center>{name}</T>
      </View>
    </Animated.View>
  );
}

function Ring({ index, progress, color }: { index: number; progress: SharedValue<number>; color: string }) {
  const style = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, progress.get() * 1.5 - index * 0.25));
    return { opacity: (1 - p) * 0.7, transform: [{ scale: 0.4 + p * 2.6 }] };
  });
  return <Animated.View style={[styles.ring, { borderColor: color }, style]} />;
}

/** Where the sparkles around the badge are, and how large. */
const SPARKLES = [
  { left: -22, top: 2, size: 48 },
  { left: 142, top: 22, size: 32 },
  { left: 124, top: 124, size: 48 },
] as const;

function Sparkle({
  index, progress, left, top, size,
}: { index: number; progress: SharedValue<number>; left: number; top: number; size: number }) {
  // Appears whole, one after the other.
  const style = useAnimatedStyle(() => ({ opacity: progress.get() > 0.25 + index * 0.2 ? 1 : 0 }));
  return (
    <Animated.View style={[{ position: 'absolute', left, top }, style]}>
      <Icon name="sparkles" size={size} />
    </Animated.View>
  );
}

function Badge({ progress }: { progress: SharedValue<number> }) {
  const theme = useTheme();
  const opacity = useSharedValue(0);
  useEffect(() => opacity.set(withDelay(150, withTiming(1, { duration: 400 }))), [opacity]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: 0.7 + 0.3 * Math.min(1, progress.get() * 2) }],
  }));
  return (
    <Animated.View style={[styles.badge, style]}>
      <PixelDisc size={108} fill={theme.glow} line={theme.line} shade={theme.glowShade} />
      <Icon name="unlock" tone="cream" size={64} color={theme.onGlow} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  center: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 130, height: 130, borderRadius: 65, borderWidth: 3 },
  badge: { width: 108, height: 108, alignItems: 'center', justifyContent: 'center' },
});
