import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, View,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import {
  addPoint, fits, gridFor, readDoodle, stickers, writeDoodle,
  type Brush, type Cell, type Grid, type Mark, type StickerName,
} from '@/core/doodle';
import { previews } from '@/services/native/previews';
import { strings } from '@/strings';
import { darkTheme, Icon, PixelFrame, RoundButton, space, T } from '@/ui';
import { DoodleLayer } from '@/ui/pixel/DoodleLayer';
import { isDarkColor } from '@/ui/pixel/shapes';
import { stickerRows } from '@/ui/pixel/stickers';
import { doodlePalette, kraft } from '@/ui/theme';

const look = { theme: darkTheme, background: darkTheme.raised };
/** The order to show them in, as drawings number them: white, red, yellow, blue, green, black. */
const COLOUR_ORDER = [0, 2, 1, 4, 3, 5] as const;
/** Smallest first, each with the width of the square that shows it. */
const SIZES = [{ brush: 2, dot: 5 }, { brush: 0, dot: 10 }, { brush: 1, dot: 18 }] as const;

type Props = {
  /** The picture to draw on: a file or a library address. Null for a sheet of paper. */
  uri: string | null;
  /** The address is a video, so its first frame is drawn on. */
  video?: boolean;
  /** The drawing so far. */
  initial: string | null;
  /** Null if nothing is left drawn. The picture itself is never changed. */
  onDone: (doodle: string | null) => void;
  onCancel: () => void;
};

/** Full screen: draw with a finger or stick on stickers. */
export function DoodleEditor({ uri, video, initial, onDone, onCancel }: Props) {
  const insets = useSafeAreaInsets();
  const [started] = useState(() => readDoodle(initial));
  const picture = usePicture(uri, video);
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  /** Every state the drawing has been in, so each step can be taken back, clearing too. */
  const [history, setHistory] = useState<(readonly Mark[])[]>(() => {
    const marks = started?.marks ?? [];
    return [[], ...marks.map((_, i) => marks.slice(0, i + 1))];
  });
  const marks = history[history.length - 1]!;
  /** What is under the finger. */
  const [live, setLive] = useState<Mark | null>(null);
  const drawing = useRef<Mark | null>(null);
  /** The one drawing it. */
  const finger = useRef<number | undefined>(undefined);
  const [tool, setTool] = useState<'pen' | StickerName>('pen');
  const [colour, setColour] = useState(0);
  const [brush, setBrush] = useState<Brush>(0);
  const [full, setFull] = useState(false);
  const grid: Grid | null = started ?? (picture.ratio === null ? null : gridFor(picture.ratio, 1));
  const changed = grid !== null && writeDoodle({ ...grid, marks }) !== writeDoodle({ ...grid, marks: started?.marks ?? [] });
  const shown = grid && area && fitted(grid, area);

  function cellAt(e: GestureResponderEvent): Cell {
    const { locationX, locationY } = e.nativeEvent;
    const at = (position: number, size: number, cells: number) =>
      Math.min(cells - 1, Math.max(0, Math.floor((position / size) * cells)));
    return { x: at(locationX, shown!.width, grid!.width), y: at(locationY, shown!.height, grid!.height) };
  }

  /** Shows the mark, unless the drawing would be too long to keep with it. */
  function hold(mark: Mark) {
    if (!fits({ ...grid!, marks: [...marks, mark] })) return setFull(true);
    drawing.current = mark;
    setLive(mark);
  }

  function start(at: Cell, from?: number) {
    finger.current = from;
    hold(tool === 'pen'
      ? { kind: 'stroke', colour, brush, points: [at] }
      : { kind: 'sticker', sticker: tool, colour, brush, at });
  }

  function move(at: Cell, from: number) {
    const mark = drawing.current;
    // Another finger resting on the picture mustn't pull the line over to it.
    if (!mark || from !== finger.current) return;
    if (mark.kind === 'sticker') return hold({ ...mark, at });
    const points = addPoint(mark.points, at);
    if (points !== mark.points) hold({ ...mark, points });
  }

  function lift() {
    const mark = drawing.current;
    if (!mark) return;
    drawing.current = null;
    setLive(null);
    setHistory((all) => [...all, [...all[all.length - 1]!, mark]]);
  }

  function undo() {
    setFull(false);
    setHistory((all) => (all.length > 1 ? all.slice(0, -1) : all));
  }

  function clear() {
    setFull(false);
    setHistory((all) => [...all, []]);
  }

  function cancel() {
    if (!changed) return onCancel();
    Alert.alert(strings.doodle.discard, undefined, [
      { text: strings.doodle.keep, style: 'cancel' },
      { text: strings.doodle.discardYes, style: 'destructive', onPress: onCancel },
    ]);
  }

  return (
    <Modal visible animationType="slide" onRequestClose={cancel}>
      <View style={styles.page} accessibilityViewIsModal>
        {/* The page is black in light mode too. */}
        <StatusBar style="light" />
        <View style={[styles.top, { paddingTop: insets.top + space.s }]}>
          <RoundButton {...look} size={44} icon="close" label={strings.doodle.cancel} onPress={cancel} />
          <T variant="heading" color={darkTheme.text} center style={{ flex: 1 }}>{strings.doodle.title}</T>
          <RoundButton
            {...look} size={44} icon="check" label={strings.doodle.done} disabled={!grid}
            onPress={() => onDone(writeDoodle({ ...grid!, marks }))}
          />
        </View>

        <View style={styles.area} onLayout={(e) => setArea(e.nativeEvent.layout)}>
          <View
            testID="doodle-canvas"
            accessible
            accessibilityLabel={strings.doodle.area}
            accessibilityHint={tool === 'pen' ? strings.doodle.penHint : strings.doodle.stickerHint}
            // Without a finger to aim, a double tap sticks the chosen sticker in the middle.
            onAccessibilityTap={() => {
              if (!grid || tool === 'pen') return;
              start({ x: Math.floor(grid.width / 2), y: Math.floor(grid.height / 2) });
              lift();
            }}
            style={[shown ?? StyleSheet.absoluteFill, uri === null && { backgroundColor: kraft }]}
            onStartShouldSetResponder={() => Boolean(shown)}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => start(cellAt(e), e.nativeEvent.identifier)}
            onResponderMove={(e) => move(cellAt(e), e.nativeEvent.identifier)}
            onResponderRelease={lift}
            onResponderTerminate={lift}
          >
            {/* Touches go to the canvas itself, so they are measured from its corner. */}
            <View style={[StyleSheet.absoluteFill, styles.untouchable]}>
              {picture.source && (
                <Image
                  source={picture.source}
                  style={StyleSheet.absoluteFill}
                  // Fitted as when the memory is opened, never stretched to the grid, which is rounded to whole cells.
                  contentFit="contain"
                  onLoad={picture.onLoad}
                  onError={picture.onError}
                />
              )}
              {grid && <DoodleLayer doodle={{ ...grid, marks: live ? [...marks, live] : marks }} />}
            </View>
          </View>
          {!grid && !picture.failed && <ActivityIndicator color={darkTheme.text} style={styles.waiting} />}
          {picture.failed && <T center color={darkTheme.text} style={styles.waiting}>{strings.doodle.failed}</T>}
        </View>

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
              <RoundButton {...look} size={46} icon="undo" label={strings.doodle.undo} disabled={history.length === 1} onPress={undo} />
              <RoundButton {...look} size={46} icon="trash" label={strings.doodle.clear} disabled={marks.length === 0} onPress={clear} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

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

/** The largest size of the grid's shape that fits the space. */
function fitted(grid: Grid, area: { width: number; height: number }) {
  const scale = Math.min(area.width / grid.width, area.height / grid.height);
  return { width: grid.width * scale, height: grid.height * scale };
}

/** What to show under the drawing, and its width over its height once that is known. */
function usePicture(uri: string | null, video = false) {
  const [still, setStill] = useState<string | null>(null);
  // A video's first frame, or a library photo that wouldn't show as it is.
  const [wantsStill, setWantsStill] = useState(video);
  const [ratio, setRatio] = useState<number | null>(uri === null ? 1 : null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!uri || !wantsStill) return;
    return previews.request(uri, video ? 'video' : 'photo', (result) => {
      if (result) setStill(result);
      else setFailed(true);
    });
  }, [uri, video, wantsStill]);

  return {
    source: wantsStill ? still : uri,
    ratio,
    failed,
    onLoad: (e: { source: { width: number; height: number } }) => {
      if (e.source.height > 0) setRatio(e.source.width / e.source.height);
    },
    onError: () => {
      if (!wantsStill && uri?.startsWith('ph://')) setWantsStill(true);
      else setFailed(true);
    },
  };
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: darkTheme.background },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.m, paddingBottom: space.s },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center', marginHorizontal: space.s },
  untouchable: { pointerEvents: 'none' },
  waiting: { position: 'absolute' },
  tray: { paddingTop: space.s, paddingHorizontal: space.m, gap: space.s },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stickers: { gap: space.xs },
  choice: { width: 48, height: 48 },
  inside: { position: 'absolute', top: 6, left: 6, right: 6, bottom: 6, alignItems: 'center', justifyContent: 'center' },
});
