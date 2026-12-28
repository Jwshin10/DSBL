import { useIsFocused } from 'expo-router';
import { memo, useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, type SharedValue,
} from 'react-native-reanimated';

import { useAppActive } from '@/features/hooks';
import { useTheme } from '@/ui';

import { CLOUD, cloudImage, CLOUDS, driftOf, edgeImage, type Cloud } from './clouds';

/** Clouds move slowly, so drawing them more often than this only costs battery (ms). */
const FRAME = 1000 / 30;

const LOOK = {
  dark: { light: '214,196,180', shade: '104,84,76', edge: '138,116,104', cloud: 0.72, mist: 0.92 },
  light: { light: '255,252,244', shade: '206,182,166', edge: '242,230,214', cloud: 0.95, mist: 0.97 },
};

/**
 * Clouds drifting around the edges of the map. They sit under everything that can be tapped but
 * the map. With Reduce Motion on they hang still.
 */
export const Fog = memo(function Fog() {
  const look = LOOK[useTheme().dark ? 'dark' : 'light'];
  const still = useReducedMotion();
  const visible = useIsFocused();
  const active = useAppActive();
  const seconds = useSharedValue(0);
  const waited = useSharedValue(0);
  const frames = useFrameCallback(({ timeSincePreviousFrame }) => {
    const wait = waited.get() + (timeSincePreviousFrame ?? 0);
    if (wait < FRAME - 2) return waited.set(wait);
    waited.set(0);
    // After a pause, carry on from the same spot.
    seconds.set(seconds.get() + Math.min(wait, 100) / 1000);
  }, false);
  const moving = visible && active && !still;
  useEffect(() => frames.setActive(moving), [frames, moving]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundImage: edgeImage(look.edge, look.mist) }]} />
      {CLOUDS.map((cloud, index) => (
        <Drifting
          key={index}
          cloud={cloud}
          index={index}
          seconds={seconds}
          image={cloudImage(cloud.shape, look.light, look.shade, look.cloud)}
        />
      ))}
    </View>
  );
});

function Drifting({
  cloud, index, seconds, image,
}: { cloud: Cloud; index: number; seconds: SharedValue<number>; image: string }) {
  const { width, height } = useWindowDimensions();
  const { x, y, size, turn } = cloud;
  const left = x * width - CLOUD.width / 2;
  const top = y * height - CLOUD.height / 2;
  const style = useAnimatedStyle(() => {
    const drift = driftOf(index, seconds.get());
    return {
      opacity: drift.opacity,
      transform: [
        { translateX: left + drift.x },
        { translateY: top + drift.y },
        { rotate: `${turn + drift.turn}deg` },
        { scale: size * drift.scale },
      ],
    };
  });
  // Drawn once and then only moved, which keeps the map smooth.
  return <Animated.View shouldRasterizeIOS style={[styles.cloud, { backgroundImage: image }, style]} />;
}

const styles = StyleSheet.create({ cloud: { position: 'absolute', left: 0, top: 0, ...CLOUD } });
