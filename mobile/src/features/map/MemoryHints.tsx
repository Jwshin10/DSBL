import { useEffect, useRef, useState, type RefObject } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import type MapView from 'react-native-maps';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { bearing } from '@/core/geo';
import { edgePoint, isInside, spreadOut } from '@/core/hints';
import { tuning } from '@/core/tuning';
import type { Signal } from '@/services/signal';
import type { PlaceView } from '@/services/unlockGate';
import { Glow } from '@/ui/Glow';

const SIZE = 300;
/** Height of the buttons and the card at the bottom. */
const BOTTOM = 170;

type Hint = { id: string; angle: number };

const sameHints = (a: readonly Hint[], b: readonly Hint[]) =>
  a.length === b.length && a.every((hint, i) => hint.id === b[i]!.id && hint.angle === b[i]!.angle);

/** A faint glow at the edge of the map toward places just out of view, nearest to the user first. */
export function MemoryHints({
  map, places, moved,
}: {
  map: RefObject<MapView | null>;
  /** Only places whose pins are shown. */
  places: readonly PlaceView[];
  moved: Pick<Signal, 'subscribe'>;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [hints, setHints] = useState<Hint[]>([]);
  /** What the hints were last worked out from. */
  const done = useRef('');

  useEffect(() => {
    let latest = 0;
    /** `places` is new with every fix, mostly with only other distances. A map that moved is always asked again. */
    async function update(mapMoved: boolean) {
      // Forgotten rather than skipped over once, as a fix may overtake this before it finishes.
      if (mapMoved) done.current = '';
      const turn = ++latest;
      const view = map.current;
      if (!view) return;
      const near = places.slice(0, tuning.mapHintCandidates);
      try {
        const camera = await view.getCamera();
        if (turn !== latest) return;
        const from = JSON.stringify([camera, width, height, insets.top, near.map((p) => [p.id, p.coordinate])]);
        if (from === done.current) return;
        const points = await Promise.all(near.map((p) => view.pointForCoordinate(p.coordinate)));
        if (turn !== latest) return;
        const visible = { left: 0, top: insets.top, right: width, bottom: height - BOTTOM };
        const away = near
          .filter((_, i) => !isInside(points[i]!, visible))
          .map((p) => ({ id: p.id, angle: bearing(camera.center, p.coordinate) - (camera.heading ?? 0) }));
        const next = spreadOut(away, tuning.mapHints, 30);
        setHints((shown) => (sameHints(shown, next) ? shown : next));
        done.current = from;
      } catch {
        // The map isn't ready. It says so when it is, by moving.
      }
    }
    void update(false);
    const stop = moved.subscribe(() => void update(true));
    return () => {
      latest = -1;
      stop();
    };
  }, [height, insets.top, map, moved, places, width]);

  const edge = { left: 0, top: 0, right: width, bottom: height - BOTTOM };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {hints.map(({ id, angle }) => (
        <HintGlow key={id} {...edgePoint(angle, edge)} />
      ))}
    </View>
  );
}

function HintGlow({ x, y }: { x: number; y: number }) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: withTiming(x - SIZE / 2, { duration: 250 }) },
      { translateY: withTiming(y - SIZE / 2, { duration: 250 }) },
    ],
  }));
  return (
    <Animated.View entering={FadeIn.duration(400)} exiting={FadeOut.duration(300)} style={styles.glow}>
      <Animated.View style={style}>
        <Glow size={SIZE} strength={0.6} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ glow: { position: 'absolute', left: 0, top: 0 } });
