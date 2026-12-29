import { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { stickers, type Brush, type Mark, type StickerName } from '@/core/doodle';
import { strings } from '@/strings';
import { darkTheme, Icon, PixelFrame, RoundButton, space, T } from '@/ui';
import { isDarkColor } from '@/ui/pixel/shapes';
import { stickerRows } from '@/ui/pixel/stickers';
import { doodlePalette } from '@/ui/theme';

export const look = { theme: darkTheme, background: darkTheme.raised };
/** The order to show them in, as drawings number them: white, red, yellow, blue, green, black. */
const COLOUR_ORDER = [0, 2, 1, 4, 3, 5] as const;
/** Smallest first, each with the width of the square that shows it. */
const SIZES = [{ brush: 2, dot: 5 }, { brush: 0, dot: 10 }, { brush: 1, dot: 18 }] as const;

export type Tool = 'pen' | StickerName;

/**
 * The colours, tools and sizes under the picture. Apart from the editor so that it isn't drawn
 * again on every step of a finger: everything passed in stays the same meanwhile.
 */
export const DoodleTray = memo(function DoodleTray({
  full, colour, tool, brush, canUndo, canClear, setColour, setTool, setBrush, setFull, setHistory,
}: {
  /** No more can be added. */
  full: boolean;
  colour: number;
  tool: Tool;
  brush: Brush;
  canUndo: boolean;
  canClear: boolean;
  setColour: (colour: number) => void;
  setTool: (tool: Tool) => void;
  setBrush: (brush: Brush) => void;
  setFull: (full: boolean) => void;
  setHistory: (next: (all: (readonly Mark[])[]) => (readonly Mark[])[]) => void;
}) {
  const insets = useSafeAreaInsets();

  function undo() {
    setFull(false);
    setHistory((all) => (all.length > 1 ? all.slice(0, -1) : all));
  }

  function clear() {
    setFull(false);
    setHistory((all) => [...all, []]);
  }

  return (
    <View style={[styles.tray, { paddingBottom: insets.bottom + space.s }]}>
      <T variant="small" color={darkTheme.secondary} center accessibilityLiveRegion="polite">
        {full ? strings.doodle.full
          : `${strings.doodle.colours[colour]} · ${tool === 'pen' ? strings.doodle.pen : strings.doodle.stickers[tool]}`}
      </T>
      <View style={styles.row}>
        {COLOUR_ORDER.map((i) => {
          const { value } = doodlePalette[i];
          return (
            <Choice key={value} label={strings.doodle.colours[i]!} selected={colour === i} onPress={() => setColour(i)}>
              <PixelFrame fill={value} line={darkTheme.line} />
              {/* A tick as well as the outline, light on dark colours and dark on light ones. */}
              {colour === i && <Icon name="check" size={16} color={isDarkColor(value) ? darkTheme.text : '#111111'} />}
            </Choice>
          );
        })}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stickers}>
        <Choice label={strings.doodle.pen} selected={tool === 'pen'} onPress={() => setTool('pen')}>
          <Icon name="draw" size={32} color={darkTheme.text} />
        </Choice>
        {stickers.map((name) => (
          <Choice key={name} label={strings.doodle.stickers[name]} selected={tool === name} onPress={() => setTool(name)}>
            <Sticker name={name} {...doodlePalette[colour]!} />
          </Choice>
        ))}
      </ScrollView>
      <View style={styles.row}>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {SIZES.map(({ brush: size, dot }) => (
            <Choice key={size} label={strings.doodle.sizes[size]!} selected={brush === size} onPress={() => setBrush(size)}>
              <View style={{ width: dot, height: dot, backgroundColor: darkTheme.text }} />
            </Choice>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: space.m }}>
          <RoundButton {...look} size={46} icon="undo" label={strings.doodle.undo} disabled={!canUndo} onPress={undo} />
          <RoundButton {...look} size={46} icon="trash" label={strings.doodle.clear} disabled={!canClear} onPress={clear} />
        </View>
      </View>
    </View>
  );
});

/** One thing to pick. The chosen one has an outline around it. */
function Choice({
  label, selected, onPress, children,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.choice}
    >
      {selected && <PixelFrame corner="large" fill={darkTheme.surface} line={darkTheme.text} />}
      <View style={styles.inside}>{children}</View>
    </Pressable>
  );
}

function Sticker({ name, value, shadow }: { name: StickerName; value: string; shadow: string }) {
  const rows = stickerRows[name];
  const size = Math.max(rows.length, rows[0]!.length);
  const path = rows
    .flatMap((row, y) => [...row.matchAll(/#/g)].map((m) => `M${m.index} ${y}h1v1h-1z`))
    .join('');
  return (
    <Svg width={30} height={30} viewBox={`${(rows[0]!.length - size) / 2} ${(rows.length - size) / 2} ${size} ${size}`}>
      {/* As on the picture, so that black still shows on the dark tray. */}
      <Path d={path} fill={shadow} transform="translate(0.6 0.6)" />
      <Path d={path} fill={value} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  tray: { paddingTop: space.s, paddingHorizontal: space.m, gap: space.s },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stickers: { gap: space.xs },
  choice: { width: 48, height: 48 },
  inside: { position: 'absolute', top: 6, left: 6, right: 6, bottom: 6, alignItems: 'center', justifyContent: 'center' },
});
