import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withTiming, ZoomIn,
} from 'react-native-reanimated';

import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { darkTheme, Icon, radius, space, T } from '@/ui';
import { Glow, GLOW } from '@/ui/Glow';

export const CARD = { width: 156, height: 208 };
const ORB = 64;
const HALO = 150;

/** What floats where a memory is: an orb that only says whose it is, then the memory's card. */
export function CardFace({
  memory, owner, revealed, onReveal, onOpen,
}: {
  memory: OpenMemory;
  owner: string;
  revealed: boolean;
  onReveal: () => void;
  onOpen: () => void;
}) {
  if (!revealed) return <Orb owner={owner} onPress={onReveal} />;
  const label = { photo: strings.look.photo, video: strings.look.video, note: strings.look.note }[memory.kind];
  return (
    <Animated.View entering={ZoomIn.duration(320)} style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onOpen} style={styles.cardBody}>
        {memory.thumbnailUri ? (
          <Image source={memory.thumbnailUri} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <View style={styles.noteCard}>
            {memory.kind === 'note' ? (
              <T color={darkTheme.text} numberOfLines={7} maxFontSizeMultiplier={1.4}>{memory.note}</T>
            ) : (
              <Icon name="photo" size={36} color={darkTheme.secondary} />
            )}
          </View>
        )}
        {memory.kind === 'video' && (
          <View style={styles.play}>
            <Icon name="play.fill" size={22} color="#fff" />
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

function Orb({ owner, onPress }: { owner: string; onPress: () => void }) {
  const breath = useSharedValue(0);
  useEffect(() => {
    // Stays still with Reduce Motion on.
    breath.set(withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.ease) }), -1, true));
  }, [breath]);
  const halo = useAnimatedStyle(() => ({
    opacity: 0.75 + 0.25 * breath.get(),
    transform: [{ scale: 0.92 + 0.12 * breath.get() }],
  }));
  return (
    <Animated.View exiting={FadeOut.duration(200)} style={styles.orbBox}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.look.orb(owner)}
        accessibilityHint={strings.look.orbHint}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onPress();
        }}
        style={styles.orbTarget}
      >
        <Animated.View style={[styles.halo, halo]}>
          <Glow size={HALO} strength={0.85} />
        </Animated.View>
        <View style={styles.orb} />
        <T variant="small" center color="#fff" numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.owner}>
          {owner}
        </T>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { ...CARD, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  cardBody: {
    flex: 1, borderRadius: radius.m, overflow: 'hidden', backgroundColor: darkTheme.surface,
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)',
  },
  noteCard: { flex: 1, padding: space.m, justifyContent: 'center', alignItems: 'center' },
  play: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  orbBox: { ...CARD, alignItems: 'center', justifyContent: 'center' },
  orbTarget: { width: HALO, height: HALO, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', left: 0, top: 0 },
  orb: {
    width: ORB, height: ORB, borderRadius: ORB / 2,
    backgroundImage: `radial-gradient(circle farthest-side at 42% 38%, #FFFFFF 0%, ${GLOW.core} 30%, ${GLOW.body} 100%)`,
  },
  owner: {
    position: 'absolute', top: HALO / 2 + ORB / 2 + 8, left: -10, right: -10, fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 },
  },
});
