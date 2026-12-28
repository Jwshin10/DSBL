import { memo, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { discPaths } from './shapes';

/** One pixel of frames, in points. */
export const PIXEL = 2;

/** How far each bar of a frame is from the top and bottom, and from the sides, in pixels. */
const CORNERS = {
  small: { line: [[0, 2], [1, 1], [2, 0]], fill: [[1, 2], [2, 1]] },
  large: { line: [[0, 4], [1, 2], [2, 1], [4, 0]], fill: [[1, 4], [2, 2], [4, 1]] },
} as const;

export type Frame = {
  fill: string;
  line: string;
  /** Colour of the edge along the bottom that makes it look raised. */
  shade?: string;
  corner?: keyof typeof CORNERS;
};

/** A frame with stepped corners, to put behind something. It is made of plain bars, so it fits any size. */
export const PixelFrame = memo(function PixelFrame({ fill, line, shade, corner = 'small' }: Frame) {
  const bars = CORNERS[corner];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bars.line.map(([y, x]) => <Bar key={`l${y}`} x={x} y={y} color={line} />)}
      {bars.fill.map(([y, x]) => <Bar key={`f${y}`} x={x} y={y} color={fill} />)}
      {shade && (
        <>
          <View style={{ position: 'absolute', bottom: PIXEL, height: PIXEL, left: 2 * PIXEL, right: 2 * PIXEL, backgroundColor: shade }} />
          <View style={{ position: 'absolute', bottom: 2 * PIXEL, height: PIXEL, left: PIXEL, right: PIXEL, backgroundColor: shade }} />
        </>
      )}
    </View>
  );
});

function Bar({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <View
      style={{ position: 'absolute', left: x * PIXEL, right: x * PIXEL, top: y * PIXEL, bottom: y * PIXEL, backgroundColor: color }}
    />
  );
}

export function PixelBox({ children, style, ...frame }: Frame & { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <PixelFrame {...frame} />
      {children}
    </View>
  );
}

/** A round shape in pixels, to put behind something. `size` is rounded to whole pixels. */
export const PixelDisc = memo(function PixelDisc({
  size, fill, line, shade,
}: { size: number; fill: string; line: string; shade?: string }) {
  const cells = Math.round(size / PIXEL);
  const paths = discPaths(cells);
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={size} height={size} viewBox={`0 0 ${cells} ${cells}`}>
      <Path d={paths.line} fill={line} />
      <Path d={paths.fill} fill={fill} />
      {shade && <Path d={paths.shade} fill={shade} />}
    </Svg>
  );
});
