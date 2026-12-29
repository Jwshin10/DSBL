import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Modal, StyleSheet, View,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  addPoint, fits, gridFor, readDoodle, writeDoodle,
  type Brush, type Cell, type Grid, type Mark, type StickerName,
} from '@/core/doodle';
import { previews } from '@/services/native/previews';
import { strings } from '@/strings';
import { darkTheme, RoundButton, space, T } from '@/ui';
import { DoodleLayer } from '@/ui/pixel/DoodleLayer';
import { kraft } from '@/ui/theme';

import { DoodleTray, look } from './DoodleTray';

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
  const [tool, setTool] = useState<'pen' | StickerName>('pen');
  const [colour, setColour] = useState(0);
  const [brush, setBrush] = useState<Brush>(0);
  const [full, setFull] = useState(false);
  const grid: Grid | null = started ?? (picture.ratio === null ? null : gridFor(picture.ratio, 1));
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

  function start(at: Cell) {
    hold(tool === 'pen'
      ? { kind: 'stroke', colour, brush, points: [at] }
      : { kind: 'sticker', sticker: tool, colour, brush, at });
  }

  function move(at: Cell) {
    const mark = drawing.current;
    if (!mark) return;
    if (mark.kind === 'sticker') {
      // A finger moving within one cell changes nothing, as with the pen.
      if (at.x !== mark.at.x || at.y !== mark.at.y) hold({ ...mark, at });
      return;
    }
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

  function cancel() {
    // Only worked out on leaving: writing out both drawings on every step of a finger is wasted.
    const changed = grid !== null && writeDoodle({ ...grid, marks }) !== writeDoodle({ ...grid, marks: started?.marks ?? [] });
    if (!changed) return onCancel();
    Alert.alert(strings.doodle.discard, undefined, [
      { text: strings.doodle.keep, style: 'cancel' },
      { text: strings.doodle.discardYes, style: 'destructive', onPress: onCancel },
    ]);
  }

  return (
    <Modal visible animationType="slide" onRequestClose={cancel}>
      <View style={styles.page} accessibilityViewIsModal>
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
            onResponderGrant={(e) => start(cellAt(e))}
            onResponderMove={(e) => move(cellAt(e))}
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

        <DoodleTray
          full={full} colour={colour} tool={tool} brush={brush}
          canUndo={history.length > 1} canClear={marks.length > 0}
          setColour={setColour} setTool={setTool} setBrush={setBrush} setFull={setFull} setHistory={setHistory}
        />
      </View>
    </Modal>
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
});
