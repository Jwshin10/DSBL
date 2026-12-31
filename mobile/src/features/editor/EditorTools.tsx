import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { stickers, type Brush, type StickerName } from '@/core/doodle';
import { CaptionBacking } from '@/features/look/CaptionBacking';
import { strings } from '@/strings';
import { Button, darkTheme, Icon, PixelDisc, PixelFrame, space, T, type IconName } from '@/ui';
import { isDarkColor } from '@/ui/pixel/shapes';
import { stickerRows } from '@/ui/pixel/stickers';
import { doodlePalette, paperTheme } from '@/ui/theme';

export type Mode = 'move' | 'draw' | 'stickers' | 'text' | 'note';

/** The order to show the colours in; drawings number them differently. */
const COLOUR_ORDER = [0, 5, 2, 6, 1, 3, 4, 7] as const;
/** Smallest first, each with the width of the square that shows it. */
const SIZES = [{ brush: 2, dot: 5 }, { brush: 0, dot: 10 }, { brush: 1, dot: 18 }] as const;

/**
 * Everything around the picture. Apart from the editor so that it isn't drawn again on every step of
 * a finger: everything passed in stays the same meanwhile.
 */
export const EditorTools = memo(function EditorTools({
  top, bottom, mode, ready, canUndo, full, noteLabel, colour, brush, setMode, setColour, setBrush, on,
}: {
  top: number;
  bottom: number;
  mode: Mode;
  /** The picture is there to be worked on. */
  ready: boolean;
  canUndo: boolean;
  /** No more can be added. */
  full: boolean;
  noteLabel: string;
  colour: number;
  brush: Brush;
  setMode: (mode: Mode) => void;
  setColour: (colour: number) => void;
  setBrush: (brush: Brush) => void;
  on: Record<'cancel' | 'undo' | 'addText' | 'done', () => void> & { stick: (sticker: StickerName) => void };
}) {
  return (
    <>
      <View style={[styles.topLeft, { top }]}>
        <ToolButton icon="close" label={strings.doodle.cancel} onPress={on.cancel} />
        {canUndo && <ToolButton icon="undo" label={strings.doodle.undo} onPress={on.undo} />}
      </View>
      <View style={[styles.tools, { top }]}>
        {mode === 'draw' ? (
          <>
            <ToolButton icon="draw" label={strings.doodle.drawTool} selected onPress={() => setMode('move')} />
            <Colours column chosen={colour} onPick={setColour} />
          </>
        ) : (
          <>
            <ToolButton icon="text" label={strings.doodle.addText} disabled={!ready} onPress={on.addText} />
            <ToolButton icon="draw" label={strings.doodle.drawTool} disabled={!ready} selected={false} onPress={() => setMode('draw')} />
            <ToolButton
              icon="sticker" label={strings.doodle.stickerTool} disabled={!ready} selected={mode === 'stickers'}
              onPress={() => setMode(mode === 'stickers' ? 'move' : 'stickers')}
            />
            <ToolButton icon="note" label={noteLabel} onPress={() => setMode('note')} />
          </>
        )}
      </View>
      {full && (
        <View pointerEvents="none" style={[styles.full, { bottom: bottom + 64 }]}>
          <CaptionBacking>
            <T color={darkTheme.text} center accessibilityLiveRegion="polite">{strings.doodle.full}</T>
          </CaptionBacking>
        </View>
      )}
      {mode === 'stickers' ? (
        <View style={[styles.sheet, { paddingBottom: bottom }]}>
          <StickerTray colour={colour} onColour={setColour} onPick={on.stick} />
        </View>
      ) : (
        <View pointerEvents="box-none" style={[styles.bottom, { bottom }]}>
          <View>{mode === 'draw' && <Sizes chosen={brush} onPick={setBrush} />}</View>
          <Button theme={darkTheme} kind="primary" icon="check" label={strings.doodle.done} onPress={on.done} />
        </View>
      )}
    </>
  );
});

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
function Sizes({ chosen, onPick }: { chosen: Brush; onPick: (brush: Brush) => void }) {
  return (
    <View style={styles.row}>
      {SIZES.map(({ brush, dot }) => (
        <Choice key={brush} label={strings.doodle.sizes[brush]!} selected={chosen === brush} onPress={() => onPick(brush)}>
          <View style={{ width: dot, height: dot, backgroundColor: darkTheme.text }} />
        </Choice>
      ))}
    </View>
  );
}

/** The stickers, in the colour chosen under them. */
function StickerTray({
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
}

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
  topLeft: { position: 'absolute', left: space.s, flexDirection: 'row', gap: space.s },
  tools: { position: 'absolute', right: space.s, alignItems: 'center', gap: space.s },
  bottom: {
    position: 'absolute', left: space.s, right: space.s, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center',
  },
  full: { position: 'absolute', left: space.l, right: space.l, alignItems: 'center' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0 },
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
