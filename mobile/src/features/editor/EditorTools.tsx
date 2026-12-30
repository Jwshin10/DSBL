import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { stickers, type Brush, type StickerName } from '@/core/doodle';
import { strings } from '@/strings';
import { darkTheme, Icon, PixelDisc, PixelFrame, space, type IconName } from '@/ui';
import { isDarkColor } from '@/ui/pixel/shapes';
import { stickerRows } from '@/ui/pixel/stickers';
import { doodlePalette, paperTheme } from '@/ui/theme';

/** The order to show the colours in; drawings number them differently. */
const COLOUR_ORDER = [0, 5, 2, 6, 1, 3, 4, 7] as const;
/** Smallest first, each with the width of the square that shows it. */
const SIZES = [{ brush: 2, dot: 5 }, { brush: 0, dot: 10 }, { brush: 1, dot: 18 }] as const;

/** A round button over the picture. One that is switched on is filled and ticked. */
export const ToolButton = memo(function ToolButton({
  icon, label, onPress, selected, disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={[styles.tool, disabled && styles.off]}
    >
      <PixelDisc size={48} fill={selected ? darkTheme.glow : darkTheme.raised} line={darkTheme.line} />
      <Icon name={icon} size={24} color={selected ? darkTheme.onGlow : darkTheme.text} />
      {selected && (
        <View style={styles.tick}>
          <PixelFrame fill={darkTheme.surface} line={darkTheme.text} />
          <Icon name="check" size={16} color={darkTheme.text} />
        </View>
      )}
    </Pressable>
  );
});

/** The colours to draw, type and stick with: down the side while drawing, else in a row. */
export const Colours = memo(function Colours({
  chosen, onPick, column,
}: {
  chosen: number;
  onPick: (colour: number) => void;
  column?: boolean;
}) {
  return (
    <View style={{ flexDirection: column ? 'column' : 'row' }}>
      {COLOUR_ORDER.map((i) => {
        const { value } = doodlePalette[i];
        return (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityLabel={strings.doodle.colours[i]}
            accessibilityState={{ selected: chosen === i }}
            onPress={() => onPick(i)}
            style={styles.swatch}
          >
            <View style={[styles.colour, chosen === i && styles.chosen]}>
              <PixelFrame fill={value} line={darkTheme.text} />
              {/* A tick as well as the size, light on dark colours and dark on light ones. */}
              {chosen === i && <Icon name="check" size={16} color={isDarkColor(value) ? darkTheme.text : paperTheme.text} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
});

/** How wide the pen is. */
export const Sizes = memo(function Sizes({ chosen, onPick }: { chosen: Brush; onPick: (brush: Brush) => void }) {
  return (
    <View style={styles.row}>
      {SIZES.map(({ brush, dot }) => (
        <Choice key={brush} label={strings.doodle.sizes[brush]!} selected={chosen === brush} onPress={() => onPick(brush)}>
          <View style={{ width: dot, height: dot, backgroundColor: darkTheme.text }} />
        </Choice>
      ))}
    </View>
  );
});

/** The stickers, in the colour chosen under them. */
export const StickerTray = memo(function StickerTray({
  colour, onColour, onPick,
}: {
  colour: number;
  onColour: (colour: number) => void;
  onPick: (sticker: StickerName) => void;
}) {
  return (
    <View style={styles.tray}>
      <PixelFrame corner="large" fill={darkTheme.surface} line={darkTheme.line} />
      <View style={styles.grid}>
        {stickers.map((name) => (
          <Choice key={name} label={strings.doodle.stickers[name]} onPress={() => onPick(name)}>
            <Sticker name={name} {...doodlePalette[colour]!} />
          </Choice>
        ))}
      </View>
      <Colours chosen={colour} onPick={onColour} />
    </View>
  );
});

/** One thing to pick. The chosen one has an outline around it. */
function Choice({
  label, selected, onPress, children,
}: {
  label: string;
  selected?: boolean;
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
      {children}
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
    <Svg width={44} height={44} viewBox={`${(rows[0]!.length - size) / 2} ${(rows.length - size) / 2} ${size} ${size}`}>
      {/* As on the picture, so that black still shows on the dark tray. */}
      <Path d={path} fill={shadow} transform="translate(0.6 0.6)" />
      <Path d={path} fill={value} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  tool: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
  tick: { position: 'absolute', right: -2, bottom: -2, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  colour: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  chosen: { width: 40, height: 40 },
  row: { flexDirection: 'row', gap: space.xs },
  choice: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  tray: { alignItems: 'center', padding: space.m, gap: space.s },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.m, maxWidth: 300 },
});
