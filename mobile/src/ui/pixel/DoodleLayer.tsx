import { memo, useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  readDoodle, strokeCells, strokeTracer,
  type Brush, type Cell, type Doodle, type Grid, type Mark, type Stamp,
} from '@/core/doodle';
import { strings } from '@/strings';

import { doodlePalette, kraft, useTheme } from '../theme';
import { PixelBox } from './PixelBox';
import { stickerRows } from './stickers';

const bar = (x: number, y: number, width: number, height: number) => `M${x} ${y}h${width}v${height}h${-width}z`;

/** Runs of neighbouring cells become one bar each, so a long drawing stays quick to draw. */
function cellsPath(cells: readonly number[], grid: Grid, size = 1, inset = 0): string {
  let path = '';
  for (let i = 0; i < cells.length; i++) {
    const from = cells[i]!;
    const x = from % grid.width;
    let length = 1;
    while (cells[i + 1] === from + length && x + length < grid.width) {
      length++;
      i++;
    }
    path += bar(x * size + inset, Math.floor(from / grid.width) * size + inset, length * size, size);
  }
  return path;
}

/**
 * Writes out a line's outline. The small pen is half a cell wide: its line is worked out on a grid
 * twice as fine, between the same points, and sits in the middle of the cells the finger passed.
 * A line asked for again has grown under the finger, and from then on only what is new is walked.
 */
function lineWriter(brush: Brush, width: number, height: number) {
  const fine = brush === 2;
  const scale = fine ? 2 : 1;
  const grid = { width: width * scale, height: height * scale };
  const outline = (cells: readonly number[]) =>
    (fine ? cellsPath(cells, grid, 0.5, 0.25) : cellsPath(cells, grid));
  let asked = false;
  let trace: ((points: readonly Cell[]) => readonly string[]) | undefined;
  return (points: readonly Cell[]): string => {
    // Most lines are only ever shown, never added to, and need nothing kept for them.
    if (!asked) {
      asked = true;
      const spread = fine ? points.map(({ x, y }) => ({ x: x * 2, y: y * 2 })) : points;
      return outline(strokeCells({ brush, points: spread }, grid));
    }
    trace ??= strokeTracer(brush, grid, outline, scale);
    return trace(points).join('');
  };
}

/** Cells to each pixel of a sticker, by brush. */
const STICKER_SCALE = [1, 2, 0.5] as const;
/** How far a mark's shadow falls, in cells, by brush. Less under the small ones, to keep them crisp. */
const SHADOW = [0.6, 0.6, 0.3] as const;

function stampPath({ sticker, brush, at }: Stamp): string {
  const rows = stickerRows[sticker];
  const scale = STICKER_SCALE[brush];
  const left = at.x - Math.floor((rows[0]!.length * scale) / 2);
  const top = at.y - Math.floor((rows.length * scale) / 2);
  let path = '';
  rows.forEach((row, y) => {
    for (const run of row.matchAll(/#+/g)) {
      path += bar(left + run.index * scale, top + y * scale, run[0].length * scale, scale);
    }
  });
  return path;
}

/** Worked out once per mark, so only the newest part of the line under the finger is redone. */
const MarkPath = memo(function MarkPath({ mark, width, height }: { mark: Mark } & Grid) {
  // Kept from one step of a finger to the next.
  const line = useMemo(() => lineWriter(mark.brush, width, height), [mark.brush, width, height]);
  const path = useMemo(() => (mark.kind === 'sticker' ? stampPath(mark) : line(mark.points)), [mark, line]);
  const colour = doodlePalette[mark.colour] ?? doodlePalette[0];
  return (
    <>
      <Path d={path} fill={colour.shadow} transform={`translate(${SHADOW[mark.brush]} ${SHADOW[mark.brush]})`} />
      <Path d={path} fill={colour.value} />
    </>
  );
});

/**
 * A drawing, laid over whatever it sits in. `fit` must match how the picture underneath is fitted,
 * so the two stay together. Nothing here can be touched.
 */
export const DoodleLayer = memo(function DoodleLayer({
  doodle, fit = 'contain',
}: {
  /** The stored text, or a drawing being made. */
  doodle: string | Doodle | null | undefined;
  fit?: 'contain' | 'cover';
}) {
  const drawing = useMemo(() => (typeof doodle === 'string' ? readDoodle(doodle) : doodle), [doodle]);
  if (!drawing) return null;
  const { width, height, marks } = drawing;
  return (
    <View
      testID="doodle"
      style={[StyleSheet.absoluteFill, styles.untouchable]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio={fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
      >
        {marks.map((mark, i) => <MarkPath key={i} mark={mark} width={width} height={height} />)}
      </Svg>
    </View>
  );
});

/** A note's drawing, on its own slip of brown paper. Nothing if there is none. */
export function DoodlePaper({ doodle, style }: { doodle: string | null | undefined; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  if (!doodle) return null;
  return (
    <PixelBox fill={kraft} line={theme.line} style={[styles.paper, style]}>
      <View style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={strings.doodle.drawing}>
        <DoodleLayer doodle={doodle} />
      </View>
    </PixelBox>
  );
}

const styles = StyleSheet.create({
  untouchable: { pointerEvents: 'none' },
  paper: { width: '100%', maxWidth: 360, aspectRatio: 1, alignSelf: 'center' },
});
