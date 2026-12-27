import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, {
  Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay,
  withTiming, type SharedValue,
} from 'react-native-reanimated';

import { strings } from '@/strings';
import { Icon, space, T, useTheme } from '@/ui';

/** The one moment that gets a real animation: a place opens because the user came back. */
export function ReturnOverlay({ name, onDone }: { name: string; onDone: () => void }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const progress = useSharedValue(still ? 1 : 0);

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    AccessibilityInfo.announceForAccessibility(`${strings.map.returnTitle}. ${name}`);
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
      style={[styles.fill, { backgroundColor: theme.dark ? 'rgba(23,16,23,0.82)' : 'rgba(252,245,235,0.86)' }]}
    >
      <View style={styles.center}>
        {!still && [0, 1, 2].map((i) => <Ring key={i} index={i} progress={progress} color={theme.glow} />)}
        <Badge progress={progress} />
      </View>
      <View style={{ gap: space.xs, padding: space.l }}>
        <T variant="title" center>{strings.map.returnTitle}</T>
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

function Badge({ progress }: { progress: SharedValue<number> }) {
  const theme = useTheme();
  const opacity = useSharedValue(0);
  useEffect(() => opacity.set(withDelay(150, withTiming(1, { duration: 400 }))), [opacity]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: 0.7 + 0.3 * Math.min(1, progress.get() * 2) }],
  }));
  return (
    <Animated.View style={[styles.badge, { backgroundColor: theme.glow }, style]}>
      <Icon name="lock.open.fill" size={44} color={theme.onGlow} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  center: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 130, height: 130, borderRadius: 65, borderWidth: 3 },
  badge: { width: 108, height: 108, borderRadius: 54, alignItems: 'center', justifyContent: 'center' },
});
