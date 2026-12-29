import { Image, type ImageProps } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, type ScrollViewInstance } from 'react-native';

const MOST = 4;
const DOUBLE_TAP = 2.5;
const DOUBLE_TAP_MS = 300;

/**
 * A photo that fills its parent and can be pinched, or double-tapped, to look closer.
 * Zooming is the iOS scroll view's own. Goes back to whole when `active` turns false.
 */
export function ZoomablePhoto({
  active = true, onZoom, overlay, ...image
}: Omit<ImageProps, 'style' | 'contentFit'> & {
  active?: boolean;
  onZoom?: (zoomed: boolean) => void;
  /** Laid over the photo, so it grows and moves with it. */
  overlay?: React.ReactNode;
}) {
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width, height: window.height });
  const scroll = useRef<ScrollViewInstance>(null);
  const zoomed = useRef(false);
  const lastTap = useRef(0);

  function report(next: boolean) {
    if (next === zoomed.current) return;
    zoomed.current = next;
    onZoom?.(next);
  }

  function zoomTo(x: number, y: number, scale: number) {
    const width = size.width / scale;
    const height = size.height / scale;
    scroll.current?.scrollResponderZoomTo({ x: x - width / 2, y: y - height / 2, width, height, animated: active });
  }

  useEffect(() => {
    if (active || !zoomed.current) return;
    zoomTo(size.width / 2, size.height / 2, 1);
    report(false);
  });

  return (
    <ScrollView
      ref={scroll}
      testID="zoom"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      minimumZoomScale={1}
      maximumZoomScale={MOST}
      centerContent
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      // A little over 1, so a pinch that settles back counts as whole.
      onScroll={(e) => report((e.nativeEvent.zoomScale ?? 1) > 1.01)}
    >
      <Pressable
        testID="zoom-tap"
        // The photo inside keeps its own label for VoiceOver.
        accessible={false}
        style={size}
        onPress={(e) => {
          const now = Date.now();
          if (now - lastTap.current > DOUBLE_TAP_MS) {
            lastTap.current = now;
            return;
          }
          lastTap.current = 0;
          const { locationX, locationY } = e.nativeEvent;
          if (zoomed.current) zoomTo(size.width / 2, size.height / 2, 1);
          else zoomTo(locationX, locationY, DOUBLE_TAP);
        }}
      >
        {/* Kept at full size, so there is detail to zoom into. */}
        <Image {...image} allowDownscaling={false} contentFit="contain" style={StyleSheet.absoluteFill} />
        {overlay}
      </Pressable>
    </ScrollView>
  );
}
