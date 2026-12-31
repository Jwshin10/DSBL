import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode,
} from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';

import type { TutorialStepID } from '@/core/tutorial';
import { PIXEL, space, useTheme } from '@/ui';

type ViewRef = ComponentRef<typeof View>;
type Box = { x: number; y: number; width: number; height: number };
type Known = {
  add: (id: TutorialStepID, view: ViewRef | null) => void;
  /** Something on the page got another size or position. */
  moved: () => void;
};
const Spots = createContext<Known | null>(null);

/** Marks the part of a page that a step is about, so it can light up. */
export function Spot({ id, style, children }: { id: TutorialStepID; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const spots = useContext(Spots);
  const view = useRef<ViewRef>(null);
  useEffect(() => {
    spots?.add(id, view.current);
    return () => spots?.add(id, null);
  }, [id, spots]);
  return (
    <View ref={view} testID={`spot-${id}`} collapsable={false} style={style} onLayout={spots?.moved}>
      {children}
    </View>
  );
}

/** Room between what lights up and the frame around it. */
const AROUND = 6;
const MOVE = { duration: 320, easing: Easing.out(Easing.cubic) };

/**
 * A page of the app to look at, not to use: touches don't reach it. Everything but the part
 * called `spot` is dimmed, and a page taller than the space for it scrolls there by itself.
 */
export function Stage({
  spot, onPressSpot, children,
}: { spot: TutorialStepID; onPressSpot: () => void; children: ReactNode }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ViewRef>(null);
  const views = useRef(new Map<TutorialStepID, ViewRef>());
  /** How tall the space is, and the page in it. */
  const height = useRef(0);
  const whole = useRef(0);
  const [box, setBox] = useState<(Box & { scroll: number }) | null>(null);

  const measure = useCallback(() => {
    const view = views.current.get(spot);
    // Where to scroll to needs both sizes. Each measures again once it is known.
    if (!view || !content.current || !height.current || !whole.current) return;
    view.measureLayout(content.current, (x, y, width, tall) => {
      if (width === 0 || tall === 0) return;
      const around = { x: x - AROUND, y: y - AROUND, width: width + 2 * AROUND, height: tall + 2 * AROUND };
      const next = { ...around, scroll: scrollFor(around, height.current, whole.current) };
      setBox((now) => (now && same(now, next) ? now : next));
    });
  }, [spot]);
  // What it lights up may have been drawn before this step, and then nothing moves.
  useEffect(measure, [measure]);
  const latest = useRef(measure);
  useEffect(() => {
    latest.current = measure;
  }, [measure]);
  const [known] = useState<Known>(() => ({
    add: (id, view) => {
      if (view) views.current.set(id, view);
      else views.current.delete(id);
    },
    moved: () => latest.current(),
  }));

  const light = useSharedValue(0);
  const [x, y, width, tall] = [useSharedValue(0), useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  const placed = useRef(false);
  useEffect(() => {
    if (!box) return;
    const to = (value: SharedValue<number>, next: number) =>
      value.set(still || !placed.current ? next : withTiming(next, MOVE));
    to(x, box.x);
    to(y, box.y);
    to(width, box.width);
    to(tall, box.height);
    scroll.current?.scrollTo({ y: box.scroll, animated: !still && placed.current });
    // A new page shows as it is for a moment, then dims around the first part.
    light.set(still ? 1 : withTiming(1, MOVE));
    placed.current = true;
  }, [box, light, still, tall, width, x, y]);

  const above = useAnimatedStyle(() => ({ height: Math.max(0, y.get()) }));
  const below = useAnimatedStyle(() => ({ top: y.get() + tall.get() }));
  const left = useAnimatedStyle(() => ({ top: y.get(), height: tall.get(), width: Math.max(0, x.get()) }));
  const right = useAnimatedStyle(() => ({ top: y.get(), height: tall.get(), left: x.get() + width.get() }));
  const frame = useAnimatedStyle(() => ({ left: x.get(), top: y.get(), width: width.get(), height: tall.get() }));
  const shown = useAnimatedStyle(() => ({ opacity: light.get() }));

  const page = useMemo(() => <Spots.Provider value={known}>{children}</Spots.Provider>, [children, known]);
  return (
    <ScrollView
      ref={scroll}
      testID="stage"
      scrollEnabled={false}
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{ flexGrow: 1 }}
      onLayout={(e) => {
        height.current = e.nativeEvent.layout.height;
        measure();
      }}
      // The words beside it say it all, and nothing on it works.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        ref={content}
        testID="stage-page"
        collapsable={false}
        style={{ flexGrow: 1 }}
        onLayout={(e) => {
          whole.current = e.nativeEvent.layout.height;
          measure();
        }}
      >
        <View pointerEvents="none" style={{ flexGrow: 1 }}>{page}</View>
        {box && (
          <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, shown]}>
            <Animated.View pointerEvents="none" style={[styles.dim, styles.above, above]} />
            <Animated.View pointerEvents="none" style={[styles.dim, styles.below, below]} />
            <Animated.View pointerEvents="none" style={[styles.dim, { left: 0 }, left]} />
            <Animated.View pointerEvents="none" style={[styles.dim, { right: 0 }, right]} />
            <Animated.View style={[styles.frame, frame]}>
              {/* Two lines, so it stands out from light and dark pages alike. */}
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.outer, { borderColor: theme.onGlow }]} />
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.inner, { borderColor: theme.glow }]} />
              {/* People tap what lights up. That goes on, as Next does. */}
              <Pressable testID="spot-tap" onPress={onPressSpot} style={StyleSheet.absoluteFill} />
            </Animated.View>
          </Animated.View>
        )}
      </View>
    </ScrollView>
  );
}

const same = <T extends object>(a: T, b: T) => (Object.keys(a) as (keyof T)[]).every((key) => a[key] === b[key]);

/**
 * Puts it in the middle, or its top in view if it is taller than the space. Never past either end
 * of the page, which iOS wouldn't prevent.
 */
export function scrollFor(box: Pick<Box, 'y' | 'height'>, height: number, whole: number): number {
  const wanted = box.height > height ? box.y - space.s : box.y + box.height / 2 - height / 2;
  return Math.max(0, Math.min(wanted, whole - height));
}

const styles = StyleSheet.create({
  dim: { position: 'absolute', backgroundColor: 'rgba(20,12,9,0.62)' },
  above: { left: 0, right: 0, top: 0 },
  below: { left: 0, right: 0, bottom: 0 },
  frame: { position: 'absolute' },
  outer: { borderWidth: PIXEL, margin: -PIXEL },
  inner: { borderWidth: PIXEL },
});
