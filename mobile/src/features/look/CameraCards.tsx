import { CameraView } from 'expo-camera';
import { memo, useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue, withTiming,
  type FrameInfo, type SharedValue,
} from 'react-native-reanimated';

import type { Avatar } from '@/core/avatar';
import {
  directionVector, easeMatrix, focalLength, layoutCards, projectToScreen,
  sameAim, standingSpots, wayTo, type Matrix, type Vector,
} from '@/core/aim';
import { edgePoint } from '@/core/hints';
import { tuning } from '@/core/tuning';
import { looksOf } from '@/features/friends/looks';
import { useFriends } from '@/features/hooks';
import { cardSpots } from '@/services/app';
import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { darkTheme, Icon, PixelDisc, PixelFrame, space, T } from '@/ui';
import { Glow } from '@/ui/Glow';

import { CARD, CardFace, LockedOrb } from './CardFace';
import { Character, CHARACTER_WIDTH } from './Character';
import { useCardFrame } from './useCardFrame';

const EDGE_GLOW = 340;
/** Between a card and whoever stands under it. */
const BELOW_CARD = 6;

export type NearPlace = {
  id: string;
  /** Null for the user's own. */
  owner: string | null;
  /** The way there, from true north. */
  heading: number;
  /** How much closer to get. Null once it's open but its memories haven't arrived. */
  togo: string | null;
  /** How brightly it glows, up to 1. */
  light: number;
};
/** How fast cards catch up with the phone. Higher is snappier but shakier. */
const FOLLOW_PER_SECOND = 14;

/**
 * The live camera with cards drawn over it by direction. Readings arrive on the JavaScript
 * thread; smoothing and placement run on the UI thread, so cards never stutter.
 * Memoised, as the screen around it redraws with every location fix.
 */
export const CameraCards = memo(function CameraCards({
  memories, near, revealed, paused, onReveal, onOpen,
}: {
  memories: OpenMemory[];
  /** Places in sight that can't be opened yet. */
  near: NearPlace[];
  /** Memories whose orb was tapped. */
  revealed: ReadonlySet<string>;
  /** A memory is being shown on top. */
  paused: boolean;
  onReveal: (id: string) => void;
  onOpen: (memory: OpenMemory) => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const people = useFriends();
  const me = people.overview?.username ?? strings.look.you;
  const target = useSharedValue<Matrix | null>(null);
  const current = useSharedValue<Matrix | null>(null);
  const onMatrix = useCallback((matrix: Matrix) => target.set(matrix), [target]);
  const frame = useCardFrame(paused, onMatrix);

  const follow = useCallback(({ timeSincePreviousFrame }: FrameInfo) => {
    'worklet';
    const to = target.get();
    if (!to) return;
    const from = current.get();
    // Caught up, for example while a memory is shown on top.
    if (from && sameAim(from, to)) return;
    const step = 1 - Math.exp((-FOLLOW_PER_SECOND * (timeSincePreviousFrame ?? 16)) / 1000);
    current.set(from ? easeMatrix(from, to, step) : to);
  }, [current, target]);
  useFrameCallback(follow);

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
  // A friend stands under the first card of each of their places.
  const friends = useMemo(() => {
    if (!frame || !layout) return [];
    const first = new Map<string, OpenMemory>();
    for (const memory of memories) if (memory.from && !first.has(memory.placeID)) first.set(memory.placeID, memory);
    const spots = standingSpots(layout, [...first.values()].map((m) => m.id));
    return [...first.values()].map((memory) => {
      const { direction, place } = spots.get(memory.id)!;
      return { memory, place, vector: directionVector(direction, frame.declination) };
    });
  }, [frame, layout, memories]);
  // Without the compass, the way to a place can't be shown.
  const orbs = useMemo(
    () =>
      frame?.reliable
        ? near.map((place) => ({
            place, vector: directionVector({ heading: place.heading, tilt: 0 }, frame.declination),
          }))
        : [],
    [frame, near],
  );
  const vectors = useMemo(() => [...cards, ...orbs].map((c) => c.vector), [cards, orbs]);
  const message = !frame
    ? strings.look.compassWait
    : !frame.reliable
      ? cards.length === 0 ? strings.look.compassNear : strings.look.compassPoor
      : vectors.length === 0 ? strings.look.nothingClose : null;
  const focal = focalLength(height, tuning.cameraFieldOfView);
  // Places in sight move with every step, but open memories don't: kept apart, their cards
  // aren't redrawn along with the orbs.
  const cardGlows = useMemo(
    () =>
      cards.map(({ memory, vector }) => (
        <EdgeGlow key={memory.id} vector={vector} matrix={current} focal={focal} width={width} height={height} />
      )),
    [cards, current, focal, width, height],
  );
  const floatingCards = useMemo(
    () =>
      cards.map(({ memory, vector }) => (
        <FloatingCard
          key={memory.id}
          vector={vector}
          matrix={current}
          focal={focal}
          width={width}
          height={height}
        >
          <CardFace
            memory={memory}
            owner={memory.from?.username ?? me}
            avatar={looksOf(people, memory.from?.id ?? null)}
            revealed={revealed.has(memory.id)}
            onReveal={() => onReveal(memory.id)}
            onOpen={() => onOpen(memory)}
          />
        </FloatingCard>
      )),
    [cards, current, focal, width, height, me, people, revealed, onReveal, onOpen],
  );

  const characters = useMemo(
    () =>
      friends.map(({ memory, place, vector }) => {
        const avatar = looksOf(people, memory.from!.id);
        return avatar && (
          <FloatingFriend
            key={memory.placeID}
            vector={vector}
            matrix={current}
            focal={focal}
            width={width}
            height={height}
            place={place}
            name={memory.from!.username}
            avatar={avatar}
            onOpen={revealed.has(memory.id) ? () => onOpen(memory) : null}
          />
        );
      }),
    [friends, current, focal, width, height, people, revealed, onOpen],
  );

  return (
    <View style={styles.fill}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" active={!paused} animateShutter={false} />
      {characters}
      {orbs.map(({ place, vector }) => (
        <EdgeGlow
          key={place.id} vector={vector} light={place.light}
          matrix={current} focal={focal} width={width} height={height}
        />
      ))}
      {orbs.map(({ place, vector }) => (
        <FloatingCard key={place.id} vector={vector} matrix={current} focal={focal} width={width} height={height}>
          <LockedOrb owner={place.owner ?? me} togo={place.togo} light={place.light} />
        </FloatingCard>
      ))}
      {cardGlows}
      {floatingCards}
      <EdgeArrow side="left" vectors={vectors} matrix={current} focal={focal} width={width} height={height} />
      <EdgeArrow side="right" vectors={vectors} matrix={current} focal={focal} width={width} height={height} />
      {message && (
        <View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[styles.compass, { bottom: insets.bottom + 90 }]}
        >
          <PixelFrame fill={darkTheme.surface} line={darkTheme.line} />
          <T center variant="small" color={darkTheme.text}>{message}</T>
        </View>
      )}
    </View>
  );
});

type View3D = { matrix: SharedValue<Matrix | null>; focal: number; width: number; height: number };

/** Moves smoothly to a new direction, as a place's changes with every step the user takes. */
function useGlide([x, y, z]: Vector) {
  const gx = useDerivedValue(() => withTiming(x, { duration: 900 }));
  const gy = useDerivedValue(() => withTiming(y, { duration: 900 }));
  const gz = useDerivedValue(() => withTiming(z, { duration: 900 }));
  return useDerivedValue((): Vector => {
    const length = Math.hypot(gx.get(), gy.get(), gz.get()) || 1;
    return [gx.get() / length, gy.get() / length, gz.get() / length];
  });
}

function FloatingCard({
  vector, matrix, focal, width, height, children,
}: { vector: Vector; children: ReactNode } & View3D) {
  const glide = useGlide(vector);
  const style = useAnimatedStyle(() => {
    const m = matrix.get();
    const p = m && projectToScreen(m, glide.get(), focal, width, height);
    if (!p || !p.inFront) return { opacity: 0, transform: [{ translateX: -9999 }, { translateY: 0 }] };
    return {
      opacity: 1,
      transform: [{ translateX: p.x - CARD.width / 2 }, { translateY: p.y - CARD.height / 2 }],
    };
  });
  return <Animated.View pointerEvents="box-none" style={[styles.card, style]}>{children}</Animated.View>;
}

/** A friend's character, moving with the cards but lower down. */
function FloatingFriend({
  vector, matrix, focal, width, height, place, name, avatar, onOpen,
}: { vector: Vector; place: number; name: string; avatar: Avatar; onOpen: (() => void) | null } & View3D) {
  const glide = useGlide(vector);
  const dx = place * CHARACTER_WIDTH;
  const dy = CARD.height / 2 + BELOW_CARD;
  const inView = useDerivedValue(() => {
    const m = matrix.get();
    const p = m && projectToScreen(m, glide.get(), focal, width, height);
    return !!p && p.inFront && p.x + dx > 0 && p.x + dx < width && p.y + dy > 0 && p.y + dy < height;
  });
  const style = useAnimatedStyle(() => {
    const m = matrix.get();
    const p = m && projectToScreen(m, glide.get(), focal, width, height);
    if (!p || !p.inFront) return { opacity: 0, transform: [{ translateX: -9999 }, { translateY: 0 }] };
    return {
      opacity: 1,
      transform: [{ translateX: p.x + dx - CHARACTER_WIDTH / 2 }, { translateY: p.y + dy }],
    };
  });
  return (
    <Animated.View pointerEvents="box-none" style={[styles.friend, style]}>
      <Character name={name} avatar={avatar} inView={inView} onOpen={onOpen} />
    </Animated.View>
  );
}

/** A faint light at the edge of the screen toward a memory out of view, stronger as it gets nearer. */
function EdgeGlow({
  vector, light = 1, matrix, focal, width, height,
}: { vector: Vector; light?: number } & View3D) {
  const glide = useGlide(vector);
  const shown = useDerivedValue(() => {
    const m = matrix.get();
    if (!m) return 0;
    const p = projectToScreen(m, glide.get(), focal, width, height);
    return !p.inFront || p.x < 0 || p.x > width || p.y < 0 || p.y > height ? 1 : 0;
  });
  const fade = useDerivedValue(() => withTiming(shown.get(), { duration: 250 }));
  const style = useAnimatedStyle(() => {
    const m = matrix.get();
    if (!m) return { opacity: 0 };
    const { angle, away } = wayTo(m, glide.get());
    const at = edgePoint(angle, { left: 0, top: 0, right: width, bottom: height });
    return {
      opacity: light * fade.get() * (0.65 - 0.35 * Math.min(1, away / 180)),
      transform: [{ translateX: at.x - EDGE_GLOW / 2 }, { translateY: at.y - EDGE_GLOW / 2 }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.glow, style]}>
      <Glow size={EDGE_GLOW} />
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
      <PixelDisc size={44} fill={darkTheme.surface} line={darkTheme.line} />
      <Icon name={side === 'left' ? 'left' : 'right'} size={24} color={darkTheme.text} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  compass: {
    position: 'absolute', left: space.l, right: space.l, padding: space.m,
  },
  fill: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
  card: { position: 'absolute', left: 0, top: 0, ...CARD },
  glow: { position: 'absolute', left: 0, top: 0 },
  friend: { position: 'absolute', left: 0, top: 0, width: CHARACTER_WIDTH },
  arrow: {
    position: 'absolute', top: '46%', width: 44, height: 44,
    alignItems: 'center', justifyContent: 'center',
  },
});
