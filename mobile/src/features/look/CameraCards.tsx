import { CameraView } from 'expo-camera';
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue, withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import {
  directionVector, easeMatrix, focalLength, layoutCards, projectToScreen,
  type Matrix, type Vector,
} from '@/core/aim';
import { tuning } from '@/core/tuning';
import { cardSpots } from '@/services/app';
import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { darkTheme, Icon, radius, space, T } from '@/ui';

import { useCardFrame } from './useCardFrame';

const CARD = { width: 156, height: 208 };
/** How fast cards catch up with the phone. Higher is snappier but shakier. */
const FOLLOW_PER_SECOND = 14;

/**
 * The live camera with cards drawn over it by direction. Readings arrive on the JavaScript
 * thread; smoothing and placement run on the UI thread, so cards never stutter.
 */
export function CameraCards({
  memories, paused, onOpen,
}: {
  memories: OpenMemory[];
  /** A memory is being shown on top. */
  paused: boolean;
  onOpen: (memory: OpenMemory) => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const target = useSharedValue<Matrix | null>(null);
  const current = useSharedValue<Matrix | null>(null);
  const onMatrix = useCallback((matrix: Matrix) => target.set(matrix), [target]);
  const frame = useCardFrame(paused, onMatrix);

  useFrameCallback(({ timeSincePreviousFrame }) => {
    const to = target.get();
    if (!to) return;
    const from = current.get();
    const step = 1 - Math.exp((-FOLLOW_PER_SECOND * (timeSincePreviousFrame ?? 16)) / 1000);
    current.set(from ? easeMatrix(from, to, step) : to);
  });

  const layout = useMemo(() => {
    if (!frame) return null;
    const spots = cardSpots.get(memories.map((m) => m.id));
    const placed = memories.map(({ id, heading }) => ({ id, heading, spot: spots.get(id) }));
    return layoutCards(placed, frame.facing, frame.reliable);
  }, [frame, memories]);
  useEffect(() => {
    // Without the compass a spot would mean nothing next time.
    if (layout && frame?.reliable) cardSpots.keep(layout);
  }, [frame, layout]);
  const cards = useMemo(() => {
    if (!frame || !layout) return [];
    return memories.map((memory) => ({
      memory,
      vector: directionVector(layout.get(memory.id)!, frame.declination),
    }));
  }, [frame, layout, memories]);
  const vectors = useMemo(() => cards.map((c) => c.vector), [cards]);
  const focal = focalLength(height, tuning.cameraFieldOfView);

  return (
    <View style={styles.fill}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" active={!paused} animateShutter={false} />
      {cards.map(({ memory, vector }) => (
        <FloatingCard
          key={memory.id}
          memory={memory}
          vector={vector}
          matrix={current}
          focal={focal}
          width={width}
          height={height}
          onPress={() => onOpen(memory)}
        />
      ))}
      <EdgeArrow side="left" vectors={vectors} matrix={current} focal={focal} width={width} height={height} />
      <EdgeArrow side="right" vectors={vectors} matrix={current} focal={focal} width={width} height={height} />
      {!frame?.reliable && (
        <View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[styles.compass, { bottom: insets.bottom + 90 }]}
        >
          <T center variant="small" color="#fff">{frame ? strings.look.compassPoor : strings.look.compassWait}</T>
        </View>
      )}
    </View>
  );
}

type View3D = { matrix: SharedValue<Matrix | null>; focal: number; width: number; height: number };

function FloatingCard({
  memory, vector, matrix, focal, width, height, onPress,
}: { memory: OpenMemory; vector: Vector; onPress: () => void } & View3D) {
  const style = useAnimatedStyle(() => {
    const m = matrix.get();
    const p = m && projectToScreen(m, vector, focal, width, height);
    if (!p || !p.inFront) return { opacity: 0, transform: [{ translateX: -9999 }, { translateY: 0 }] };
    return {
      opacity: 1,
      transform: [{ translateX: p.x - CARD.width / 2 }, { translateY: p.y - CARD.height / 2 }],
    };
  });
  const label = { photo: strings.look.photo, video: strings.look.video, note: strings.look.note }[memory.kind];
  return (
    <Animated.View style={[styles.card, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.cardBody}>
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

/** Points toward cards that are out of view on one side. */
function EdgeArrow({
  side, vectors, matrix, focal, width, height,
}: { side: 'left' | 'right'; vectors: readonly Vector[] } & View3D) {
  const wanted = useDerivedValue(() => {
    const m = matrix.get();
    if (!m) return false;
    for (const v of vectors) {
      const p = projectToScreen(m, v, focal, width, height);
      const outside = !p.inFront || p.x < -CARD.width / 2 || p.x > width + CARD.width / 2;
      // For a card behind, x still says which way round is shorter.
      if (outside && (p.x > width / 2) === (side === 'right')) return true;
    }
    return false;
  });
  const style = useAnimatedStyle(() => ({ opacity: withTiming(wanted.get() ? 0.95 : 0, { duration: 180 }) }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.arrow, side === 'left' ? { left: space.s } : { right: space.s }, style]}
    >
      <Icon name={side === 'left' ? 'chevron.left' : 'chevron.right'} size={24} color="#fff" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  compass: {
    position: 'absolute', left: space.l, right: space.l, padding: space.m,
    borderRadius: radius.m, backgroundColor: 'rgba(0,0,0,0.6)',
  },
  fill: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
  card: {
    position: 'absolute', left: 0, top: 0, ...CARD,
    shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 8 },
  },
  cardBody: {
    flex: 1, borderRadius: radius.m, overflow: 'hidden', backgroundColor: darkTheme.surface,
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)',
  },
  noteCard: { flex: 1, padding: space.m, justifyContent: 'center', alignItems: 'center' },
  play: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  arrow: {
    position: 'absolute', top: '46%', width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center',
  },
});
