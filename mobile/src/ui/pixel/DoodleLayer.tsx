import { memo, useMemo, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import {
  readDoodle, strokeCells, strokeTracer,
  type Brush, type Caption, type Cell, type Doodle, type Grid, type Stamp, type Stroke,
} from '@/core/doodle';
import { strings } from '@/strings';

import { darkTheme, doodlePalette, kraft, paperTheme, PIXEL_FONT, useTheme } from '../theme';
import { PixelBox } from './PixelBox';
import { box, isDarkColor } from './shapes';
import { stickerRows } from './stickers';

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
    path += box(x * size + inset, Math.floor(from / grid.width) * size + inset, length * size, size);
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
export const STICKER_SCALE = [1, 2, 0.5] as const;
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
      path += box(left + run.index * scale, top + y * scale, run[0].length * scale, scale);
    }
  });
  return path;
}

/** Worked out once per mark, so only the newest part of the line under the finger is redone. */
const MarkPath = memo(function MarkPath({ mark, width, height }: { mark: Stroke | Stamp } & Grid) {
  // Kept from one step of a finger to the next.
  const line = useMemo(() => lineWriter(mark.brush, width, height), [mark.brush, width, height]);
  const path = useMemo(() => (mark.kind === 'sticker' ? stampPath(mark) : line(mark.points)), [mark, line]);
  const colour = doodlePalette[mark.colour] ?? doodlePalette[0];
  const drawn = (
    <>
      <Path d={path} fill={colour.shadow} transform={`translate(${SHADOW[mark.brush]} ${SHADOW[mark.brush]})`} />
      <Path d={path} fill={colour.value} />
    </>
  );
  if (mark.kind === 'stroke') return drawn;
  const { size = 100, turn = 0, at } = mark;
  if (size === 100 && turn === 0) return drawn;
  // Turned and sized about its middle.
  return (
    <G transform={`translate(${at.x} ${at.y}) rotate(${turn}) scale(${size / 100}) translate(${-at.x} ${-at.y})`}>
      {drawn}
    </G>
  );
});

/** How tall each style's letters are, as a share of the picture's width, at size 100. */
const CAPTION_FONT = { bar: 0.047, big: 0.11, label: 0.07 } as const;

export const captionFont = (caption: Pick<Caption, 'style' | 'size'>, pictureWidth: number) =>
  (pictureWidth * CAPTION_FONT[caption.style] * caption.size) / 100;

/** How typed text looks, wherever it is shown, so that it is typed as it will be seen. */
export function captionLook(
  { style, colour }: Pick<Caption, 'style' | 'colour'>, font: number,
): { box: ViewStyle; text: TextStyle } {
  const { value, shadow } = doodlePalette[colour] ?? doodlePalette[0];
  const lines: TextStyle = { fontSize: font, lineHeight: font * 1.25, textAlign: 'center' };
  if (style === 'bar') {
    // See-through, and light behind the blue and black letters, which a dark strip would swallow.
    const fill = colour === 4 || colour === 5 ? 'rgba(255,248,234,0.82)' : 'rgba(0,0,0,0.6)';
    return {
      box: { alignSelf: 'stretch', backgroundColor: fill, paddingVertical: font * 0.35, paddingHorizontal: font * 0.6 },
      text: { ...lines, color: value },
    };
  }
  if (style === 'big') {
    return {
      box: { padding: font * 0.15 },
      text: {
        ...lines, fontFamily: PIXEL_FONT, color: value,
        textShadowColor: shadow, textShadowOffset: { width: font * 0.06, height: font * 0.06 }, textShadowRadius: 1,
      },
    };
  }
  return {
    box: { backgroundColor: value, paddingVertical: font * 0.15, paddingHorizontal: font * 0.4 },
    text: { ...lines, fontFamily: PIXEL_FONT, color: isDarkColor(value) ? darkTheme.text : paperTheme.text },
  };
}

type Size = { width: number; height: number };

/** One piece of text, with its middle on its spot. `picture` is the size the grid is shown at. */
const CaptionText = memo(function CaptionText({
  mark, index, picture, scale, onSize,
}: {
  mark: Caption;
  index: number;
  picture: Size;
  /** Points to a cell. */
  scale: number;
  onSize?: (index: number, size: Size) => void;
}) {
  const bar = mark.style === 'bar';
  const look = captionLook(mark, captionFont(mark, picture.width));
  const x = (mark.at.x + 0.5) * scale;
  const y = (mark.at.y + 0.5) * scale;
  return (
    // A space much larger than the text, centred on its spot, so it needn't be measured first.
    <View
      style={[
        styles.spot,
        bar ? { left: 0, width: picture.width } : { left: x - picture.width, width: 2 * picture.width },
        { top: y - picture.height, height: 2 * picture.height },
      ]}
    >
      <View
        testID="caption"
        onLayout={onSize && ((e) => onSize(index, e.nativeEvent.layout))}
        style={[look.box, !bar && { maxWidth: picture.width * 0.9, transform: [{ rotate: `${mark.turn}deg` }] }]}
      >
        {/* Its size is part of the picture, not of the phone's text size. */}
        <Text allowFontScaling={false} style={look.text}>{mark.text}</Text>
      </View>
    </View>
  );
});

/**
 * A drawing with its stickers and text, laid over whatever it sits in. `fit` must match how the
 * picture underneath is fitted, so the two stay together. Nothing here can be touched. Text is
 * always above what is drawn.
 */
export const DoodleLayer = memo(function DoodleLayer({
  doodle, fit = 'contain', onCaptionSize,
}: {
  /** The stored text, or a drawing being made. */
  doodle: string | Doodle | null | undefined;
  fit?: 'contain' | 'cover';
  /** How big each piece of text came out, by its place in the marks. */
  onCaptionSize?: (index: number, size: Size) => void;
}) {
  const drawing = useMemo(() => (typeof doodle === 'string' ? readDoodle(doodle) : doodle), [doodle]);
  /** Needed to place text, which is not part of the scaled drawing. */
  const [area, setArea] = useState<Size | null>(null);
  const { width = 1, height = 1, marks } = drawing ?? {};
  const scale = area && (fit === 'cover' ? Math.max : Math.min)(area.width / width, area.height / height);
  // The same one while something is being drawn, so the text isn't redrawn with every step of a finger.
  const picture = useMemo(() => (scale ? { width: width * scale, height: height * scale } : null), [height, scale, width]);
  if (!marks) return null;
  return (
    <View
      testID="doodle"
      style={[StyleSheet.absoluteFill, styles.layer]}
      onLayout={(e) => setArea(e.nativeEvent.layout)}
    >
      <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio={fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
        >
          {marks.map((mark, i) => mark.kind !== 'text' && <MarkPath key={i} mark={mark} width={width} height={height} />)}
        </Svg>
      </View>
      {picture && (
        // Cut off at the picture's edges, wherever it is shown.
        <View
          style={[
            styles.picture, picture,
            { left: (area!.width - picture.width) / 2, top: (area!.height - picture.height) / 2 },
          ]}
        >
          {marks.map((mark, i) => mark.kind === 'text' && (
            <CaptionText key={i} mark={mark} index={i} picture={picture} scale={scale!} onSize={onCaptionSize} />
          ))}
        </View>
      )}
    </View>
  );
});

/** A note's drawing, on its own slip of brown paper. Nothing if there is none. */
export function DoodlePaper({ doodle, style }: { doodle: string | Doodle | null | undefined; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const drawing = useMemo(() => (typeof doodle === 'string' ? readDoodle(doodle) : doodle), [doodle]);
  if (!doodle) return null;
  const words = drawing?.marks.flatMap((mark) => (mark.kind === 'text' ? [mark.text] : [])) ?? [];
  return (
    <PixelBox fill={kraft} line={theme.line} style={[styles.paper, style]}>
      <View
        style={StyleSheet.absoluteFill}
        accessible
        accessibilityRole="image"
        accessibilityLabel={[strings.doodle.drawing, ...words].join(', ')}
      >
        <DoodleLayer doodle={drawing} />
      </View>
    </PixelBox>
  );
}

const styles = StyleSheet.create({
  layer: { pointerEvents: 'none' },
  picture: { position: 'absolute', overflow: 'hidden' },
  spot: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  paper: { width: '100%', maxWidth: 360, aspectRatio: 1, alignSelf: 'center' },
});
