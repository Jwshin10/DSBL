import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Pressable, StyleSheet, TextInput, View,
  type AccessibilityActionEvent, type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  addPoint, clampSize, fits, gridFor, readDoodle, textStyles, wrapTurn, writeDoodle,
  type Brush, type Caption, type Cell, type Grid, type Mark, type Stamp, type StickerName, type TextStyle, type Stroke,
} from '@/core/doodle';
import { tuning } from '@/core/tuning';
import { CaptionBacking } from '@/features/look/CaptionBacking';
import { previews } from '@/services/native/previews';
import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, darkTheme, Icon, Input, PixelFrame, space, T } from '@/ui';
import { captionFont, captionLook, DoodleLayer, STICKER_SCALE } from '@/ui/pixel/DoodleLayer';
import { stickerRows } from '@/ui/pixel/stickers';
import { kraft } from '@/ui/theme';

import { Colours, Sizes, StickerTray, ToolButton } from './EditorTools';

/** What the editor hands back. */
export type Edit = { note: string | null; doodle: string | null };
/** What it needs of a memory. */
export type Editable = Pick<OpenMemory, 'kind' | 'note' | 'doodle' | 'mediaUri' | 'thumbnailUri'>;

export type MemoryEditorProps = {
  memory: Editable;
  onDone: (edit: Edit) => void;
  onCancel: () => void;
};

/** Stickers and text: the things that can be picked up again once they are on the picture. */
type Item = Stamp | Caption;
type Mode = 'move' | 'draw' | 'stickers' | 'text' | 'note';
type Point = { x: number; y: number };
type Size = { width: number; height: number };
/** Text being typed, and which piece it replaces. */
type Typing = { index: number | null; mark: Caption };

/** What one touch is doing, from the finger going down to it lifting. */
type Gesture = {
  /** Where it started, on the canvas and on the screen. */
  from: Point;
  page: Point;
  moved: boolean;
} & (
  | { kind: 'line'; mark: Stroke }
  | { kind: 'empty' }
  | {
    kind: 'item';
    index: number;
    start: Item;
    mark: Item;
    /** Once a second finger is down: how the two lay then. */
    pinch: { distance: number; angle: number; size: number; turn: number } | null;
    /** Over the bin, so lifting throws it away. */
    binned: boolean;
  }
);

/** A finger that stays this close to where it went down has tapped (points). */
const TAP = 6;
/** The bin's middle is this far above the picture's lower edge, and this close to it counts (points). */
const BIN = { up: 36, reach: 44 };
/** Half the smallest area that can be picked up (points). */
const REACH = 22;

/**
 * Full screen, over the picture: draw with a finger, type on it, stick things on it and change the
 * note. The picture itself is never changed.
 */
export function MemoryEditor({ memory, onDone, onCancel }: MemoryEditorProps) {
  const insets = useSafeAreaInsets();
  const isNote = memory.kind === 'note';
  // A video's still stands in for it; a note has only its paper.
  const uri = isNote ? null : memory.kind === 'video' ? (memory.thumbnailUri ?? memory.mediaUri) : memory.mediaUri;
  const picture = usePicture(isNote, uri, memory.kind === 'video' && !memory.thumbnailUri);
  const [started] = useState(() => readDoodle(memory.doodle));
  /** Every state it has been in, so each step can be taken back. */
  const [history, setHistory] = useState<(readonly Mark[])[]>(() => {
    const marks = started?.marks ?? [];
    return [[], ...marks.map((_, i) => marks.slice(0, i + 1))];
  });
  const marks = history[history.length - 1]!;
  const [note, setNote] = useState(memory.note ?? '');
  const [mode, setMode] = useState<Mode>('move');
  const [colour, setColour] = useState(0);
  const [brush, setBrush] = useState<Brush>(0);
  const [full, setFull] = useState(false);
  const [typing, setTyping] = useState<Typing | null>(null);
  const [writing, setWriting] = useState('');
  /** What is under the finger, so it can be shown before it is kept. */
  const [live, setLive] = useState<{ index: number; mark: Mark; binned?: boolean } | null>(null);
  const [area, setArea] = useState<Size | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const lastStyle = useRef<TextStyle>('bar');
  const captionSizes = useRef(new Map<number, Size>());
  const onCaptionSize = useCallback((index: number, size: Size) => void captionSizes.current.set(index, size), []);

  const grid: Grid | null = started ?? (picture.ratio === null ? null : gridFor(picture.ratio, 1));
  const shown = grid && area && fitted(grid, area);
  /** Points to a cell. */
  const scale = shown && grid ? shown.width / grid.width : 1;

  /** Keeps a new state, unless it would be too long to store. */
  function keep(next: readonly Mark[]) {
    if (!grid || !fits({ ...grid, marks: next })) return setFull(true);
    setFull(false);
    setHistory((all) => [...all, next]);
  }

  const without = (index: number) => marks.filter((_, i) => i !== index);

  function undo() {
    setFull(false);
    setHistory((all) => (all.length > 1 ? all.slice(0, -1) : all));
  }

  const cellAt = (at: Point): Cell => ({
    x: Math.min(grid!.width - 1, Math.max(0, Math.floor(at.x / scale))),
    y: Math.min(grid!.height - 1, Math.max(0, Math.floor(at.y / scale))),
  });
  const centre = (): Cell => ({ x: Math.floor(grid!.width / 2), y: Math.floor(grid!.height / 2) });

  function sizeOf(item: Item, index: number): Size {
    if (item.kind === 'sticker') {
      const rows = stickerRows[item.sticker];
      const cell = STICKER_SCALE[item.brush] * ((item.size ?? 100) / 100) * scale;
      return { width: rows[0]!.length * cell, height: rows.length * cell };
    }
    const measured = captionSizes.current.get(index);
    if (item.style === 'bar') return { width: shown!.width, height: measured?.height ?? 0 };
    return measured ?? { width: shown!.width / 2, height: 2 * captionFont(item, shown!.width) };
  }

  const middle = (at: Cell): Point => ({ x: (at.x + 0.5) * scale, y: (at.y + 0.5) * scale });

  /** The topmost thing under the finger. Text lies above stickers, as it is drawn. */
  function itemAt(point: Point): number | null {
    for (const kind of ['text', 'sticker'] as const) {
      for (let index = marks.length - 1; index >= 0; index--) {
        const item = marks[index]!;
        if (item.kind !== kind) continue;
        const { width, height } = sizeOf(item, index);
        const at = middle(item.at);
        const turn = (-(item.turn ?? 0) * Math.PI) / 180;
        const dx = point.x - at.x;
        const dy = point.y - at.y;
        const x = dx * Math.cos(turn) - dy * Math.sin(turn);
        const y = dx * Math.sin(turn) + dy * Math.cos(turn);
        if (Math.abs(x) <= Math.max(REACH, width / 2) && Math.abs(y) <= Math.max(REACH, height / 2)) return index;
      }
    }
    return null;
  }

  /** The thing closest to a point, for two fingers that went down beside it. */
  function nearest(point: Point): number | null {
    let best: number | null = null;
    let least = Infinity;
    marks.forEach((mark, index) => {
      if (mark.kind === 'stroke') return;
      const at = middle(mark.at);
      const away = Math.hypot(at.x - point.x, at.y - point.y);
      if (away <= least) [best, least] = [index, away];
    });
    return best;
  }

  const grab = (index: number, from: Point, page: Point): Gesture => {
    const item = marks[index] as Item;
    return { kind: 'item', index, start: item, mark: item, pinch: null, binned: false, from, page, moved: false };
  };

  function start(e: GestureResponderEvent) {
    const { locationX, locationY, pageX, pageY } = e.nativeEvent;
    const from = { x: locationX, y: locationY };
    const page = { x: pageX, y: pageY };
    if (mode === 'draw') {
      const mark: Stroke = { kind: 'stroke', colour, brush, points: [cellAt(from)] };
      if (!fits({ ...grid!, marks: [...marks, mark] })) return setFull(true);
      gesture.current = { kind: 'line', mark, from, page, moved: false };
      setLive({ index: marks.length, mark });
      return;
    }
    const index = itemAt(from);
    gesture.current = index === null ? { kind: 'empty', from, page, moved: false } : grab(index, from, page);
  }

  function move(e: GestureResponderEvent) {
    let now = gesture.current;
    if (!now) return;
    const { nativeEvent: event } = e;
    if (now.kind === 'line') {
      // A second finger would make the line jump to it.
      if ((event.touches?.length ?? 0) > 1) return;
      const points = addPoint(now.mark.points, cellAt({ x: event.locationX, y: event.locationY }));
      if (points === now.mark.points) return;
      const mark = { ...now.mark, points };
      if (!fits({ ...grid!, marks: [...marks, mark] })) return setFull(true);
      now.mark = mark;
      setLive({ index: marks.length, mark });
      return;
    }
    const [first, second] = event.touches ?? [];
    if (first && second) {
      const distance = Math.hypot(second.pageX - first.pageX, second.pageY - first.pageY);
      const angle = (Math.atan2(second.pageY - first.pageY, second.pageX - first.pageX) * 180) / Math.PI;
      if (now.kind === 'empty') {
        // Two fingers are never a tap, so no text is started when they lift.
        now.moved = true;
        const between = {
          x: now.from.x + (first.pageX + second.pageX) / 2 - now.page.x,
          y: now.from.y + (first.pageY + second.pageY) / 2 - now.page.y,
        };
        const index = nearest(between);
        if (index === null) return;
        now = gesture.current = grab(index, now.from, now.page);
      }
      if (now.kind !== 'item') return;
      // A second finger is never a tap.
      now.moved = true;
      now.binned = false;
      now.pinch ??= { distance, angle, size: now.mark.size ?? 100, turn: now.mark.turn ?? 0 };
      // A bar is always as wide as the picture and level.
      if (now.mark.kind === 'text' && now.mark.style === 'bar') return;
      const turn = wrapTurn(now.pinch.turn + angle - now.pinch.angle);
      hold(now, {
        ...now.mark,
        size: clampSize((now.pinch.size * distance) / Math.max(1, now.pinch.distance)),
        // Settles level when nearly so.
        turn: turn < 5 || turn > 355 ? 0 : turn,
      });
      return;
    }
    const dx = (first?.pageX ?? event.pageX) - now.page.x;
    const dy = (first?.pageY ?? event.pageY) - now.page.y;
    if (!now.moved && Math.abs(dx) <= TAP && Math.abs(dy) <= TAP) return;
    now.moved = true;
    // After two fingers, the one left behind would make it jump.
    if (now.kind !== 'item' || now.pinch) return;
    const bar = now.start.kind === 'text' && now.start.style === 'bar';
    const clamp = (value: number, cells: number) => Math.min(cells - 1, Math.max(0, value));
    const at = {
      x: bar ? now.start.at.x : clamp(now.start.at.x + Math.round(dx / scale), grid!.width),
      y: clamp(now.start.at.y + Math.round(dy / scale), grid!.height),
    };
    now.binned = Math.hypot(now.from.x + dx - shown!.width / 2, now.from.y + dy - (shown!.height - BIN.up)) <= BIN.reach;
    hold(now, { ...now.mark, at });
  }

  /** Shows the thing where the fingers have it. */
  function hold(now: Extract<Gesture, { kind: 'item' }>, mark: Item) {
    const next = marks.map((m, i) => (i === now.index ? mark : m));
    if (!fits({ ...grid!, marks: next })) return setFull(true);
    now.mark = mark;
    setLive({ index: now.index, mark, binned: now.binned });
  }

  function lift() {
    const now = gesture.current;
    if (!now) return;
    gesture.current = null;
    setLive(null);
    if (now.kind === 'line') return keep([...marks, now.mark]);
    if (now.kind === 'empty') {
      // Tapping the picture starts typing there.
      if (!now.moved) type(cellAt(now.from).y);
      return;
    }
    if (!now.moved) {
      if (now.start.kind === 'text') setTypingOn(now.index, now.start);
      return;
    }
    if (now.binned) return keep(without(now.index));
    // What was last moved goes on top.
    if (now.mark !== now.start) keep([...without(now.index), now.mark]);
  }

  function setTypingOn(index: number | null, mark: Caption) {
    setTyping({ index, mark });
    setMode('text');
  }

  /** New text, its middle at this height. */
  function type(y: number) {
    const style = lastStyle.current;
    setTypingOn(null, { kind: 'text', text: '', style, colour, at: { x: centre().x, y }, size: 100, turn: 0 });
  }

  const change = (mark: Partial<Caption>) => setTyping((t) => t && { ...t, mark: { ...t.mark, ...mark } });

  function nextStyle() {
    const style = textStyles[(textStyles.indexOf(typing!.mark.style) + 1) % textStyles.length]!;
    lastStyle.current = style;
    change(style === 'bar' ? { style, at: { x: centre().x, y: typing!.mark.at.y }, size: 100, turn: 0 } : { style });
  }

  function typed() {
    const { index, mark } = typing!;
    setTyping(null);
    setMode('move');
    const text = mark.text.trim();
    const next = { ...mark, text };
    if (index === null) {
      if (text) keep([...marks, next]);
    } else if (!text) keep(without(index));
    else if (next.text !== (marks[index] as Caption).text || next.style !== (marks[index] as Caption).style || next.colour !== (marks[index] as Caption).colour) {
      keep([...without(index), next]);
    }
  }

  function stick(sticker: StickerName) {
    setMode('move');
    keep([...marks, { kind: 'sticker', sticker, colour, brush: 1, at: centre() }]);
  }

  /** What VoiceOver can do to a sticker or text, in place of fingers. */
  function act(index: number, e: AccessibilityActionEvent) {
    const item = marks[index] as Item;
    const { actionName } = e.nativeEvent;
    if (actionName === 'activate') {
      if (item.kind === 'text') setTypingOn(index, item);
      return;
    }
    if (actionName === 'delete') return keep(without(index));
    const step = Math.round(tuning.editorStep * Math.max(grid!.width, grid!.height));
    const moved = (x: number, y: number) => ({
      at: {
        x: Math.min(grid!.width - 1, Math.max(0, item.at.x + x * step)),
        y: Math.min(grid!.height - 1, Math.max(0, item.at.y + y * step)),
      },
    });
    const changes: Record<string, Partial<Item>> = {
      bigger: { size: clampSize((item.size ?? 100) * 1.25) },
      smaller: { size: clampSize((item.size ?? 100) / 1.25) },
      turn: { turn: wrapTurn((item.turn ?? 0) + 45) },
      up: moved(0, -1),
      down: moved(0, 1),
      left: moved(-1, 0),
      right: moved(1, 0),
    };
    if (changes[actionName]) keep(marks.map((m, i) => (i === index ? { ...item, ...changes[actionName] } as Item : m)));
  }

  /** The drawing as it would be stored. Untouched, it stays exactly as it was. */
  function result(): string | null {
    if (!grid) return memory.doodle;
    const code = writeDoodle({ ...grid, marks });
    return code === writeDoodle({ ...grid, marks: started?.marks ?? [] }) ? memory.doodle : code;
  }

  function cancel() {
    if (result() === memory.doodle && note === (memory.note ?? '')) return onCancel();
    Alert.alert(strings.doodle.discard, undefined, [
      { text: strings.doodle.keep, style: 'cancel' },
      { text: strings.doodle.discardYes, style: 'destructive', onPress: onCancel },
    ]);
  }

  const visible = live
    ? live.index === marks.length ? [...marks, live.mark] : marks.map((m, i) => (i === live.index ? live.mark : m))
    : typing?.index != null ? without(typing.index) : marks;
  const dragging = live !== null && live.mark.kind !== 'stroke';
  const canUndo = history.length > 1;
  const top = insets.top + space.s;
  const bottom = insets.bottom + space.s;
  // Out of the way while a finger is at work, and while something else is being done.
  const hidden = live !== null || mode === 'text' || mode === 'note';
  const noteLabel = memory.note || note ? strings.memory.editNote : strings.memory.addNote;

  return (
    <Modal visible animationType="fade" onRequestClose={cancel}>
      <View style={styles.page} accessibilityViewIsModal>
        <StatusBar style="light" />
        <View style={[styles.stage, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          {isNote && (
            <T color={darkTheme.text} center numberOfLines={3} style={styles.words}>{note}</T>
          )}
          <View testID="editor-area" style={styles.area} onLayout={(e) => setArea(e.nativeEvent.layout)}>
            <View
              testID="editor-canvas"
              // Drawing needs the canvas itself; otherwise VoiceOver goes to what is on it.
              accessible={mode === 'draw'}
              accessibilityLabel={strings.doodle.area}
              accessibilityHint={mode === 'draw' ? strings.doodle.penHint : undefined}
              style={[shown ?? StyleSheet.absoluteFill, isNote && { backgroundColor: kraft }]}
              onStartShouldSetResponder={() => Boolean(shown)}
              onResponderTerminationRequest={() => false}
              onResponderGrant={start}
              onResponderMove={move}
              onResponderRelease={lift}
              onResponderTerminate={lift}
            >
              {/* Touches go to the canvas itself, so they are measured from its corner. */}
              <View
                style={[StyleSheet.absoluteFill, styles.untouchable]}
                // VoiceOver has the handles below instead.
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                {picture.source && (
                  <Image
                    testID="editor-picture"
                    source={picture.source}
                    style={StyleSheet.absoluteFill}
                    // Fitted as when the memory is opened, never stretched to the grid, which is rounded to whole cells.
                    contentFit="contain"
                    onLoad={picture.onLoad}
                    onError={picture.onError}
                  />
                )}
                {grid && <DoodleLayer doodle={{ ...grid, marks: visible }} onCaptionSize={onCaptionSize} />}
                {dragging && shown && (
                  <View style={[styles.bin, { left: shown.width / 2 - 28, top: shown.height - BIN.up - 28 }, live.binned && styles.binned]}>
                    <PixelFrame corner="large" fill={live.binned ? darkTheme.danger : darkTheme.raised} line={darkTheme.text} />
                    <Icon name="trash" size={live.binned ? 40 : 28} />
                  </View>
                )}
              </View>
              {shown && mode === 'move' && !live && marks.map((mark, index) => {
                if (mark.kind === 'stroke') return null;
                const { width, height } = sizeOf(mark, index);
                const at = middle(mark.at);
                // A bar is always level and as wide as the picture, so it only goes up and down.
                const actions = mark.kind === 'text' && mark.style === 'bar'
                  ? (['delete', 'up', 'down'] as const)
                  : (['delete', 'bigger', 'smaller', 'turn', 'up', 'down', 'left', 'right'] as const);
                const labels = {
                  delete: strings.doodle.remove, bigger: strings.doodle.bigger, smaller: strings.doodle.smaller,
                  turn: strings.doodle.turn, up: strings.doodle.moveUp, down: strings.doodle.moveDown,
                  left: strings.doodle.moveLeft, right: strings.doodle.moveRight,
                };
                return (
                  <View
                    key={index}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={mark.kind === 'text'
                      ? strings.doodle.textItem(mark.text)
                      : strings.doodle.stickerItem(strings.doodle.stickers[mark.sticker])}
                    accessibilityHint={mark.kind === 'text' ? strings.doodle.textItemHint : strings.doodle.itemHint}
                    accessibilityActions={[{ name: 'activate' }, ...actions.map((name) => ({ name, label: labels[name] }))]}
                    onAccessibilityAction={(e) => act(index, e)}
                    onAccessibilityTap={() => mark.kind === 'text' && setTypingOn(index, mark)}
                    style={[styles.handle, { left: at.x - width / 2, top: at.y - height / 2, width, height }]}
                  />
                );
              })}
            </View>
            {!grid && !picture.failed && <ActivityIndicator color={darkTheme.text} style={styles.waiting} />}
            {picture.failed && <T center color={darkTheme.text} style={styles.waiting}>{strings.doodle.failed}</T>}
          </View>
        </View>

        {mode === 'stickers' && (
          <Pressable
            accessibilityRole="button" accessibilityLabel={strings.common.close}
            style={StyleSheet.absoluteFill} onPress={() => setMode('move')}
          />
        )}

        <View
          pointerEvents={hidden ? 'none' : 'box-none'}
          accessibilityElementsHidden={hidden}
          importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
          style={[StyleSheet.absoluteFill, hidden && styles.hidden]}
        >
          <View style={[styles.topLeft, { top }]}>
            <ToolButton icon="close" label={strings.doodle.cancel} onPress={cancel} />
            {canUndo && <ToolButton icon="undo" label={strings.doodle.undo} onPress={undo} />}
          </View>
          <View style={[styles.tools, { top }]}>
            {mode === 'draw' ? (
              <>
                <ToolButton icon="draw" label={strings.doodle.drawTool} selected onPress={() => setMode('move')} />
                <Colours column chosen={colour} onPick={setColour} />
              </>
            ) : (
              <>
                <ToolButton icon="text" label={strings.doodle.addText} disabled={!shown} onPress={() => type(centre().y)} />
                <ToolButton icon="draw" label={strings.doodle.drawTool} disabled={!shown} selected={false} onPress={() => setMode('draw')} />
                <ToolButton
                  icon="sticker" label={strings.doodle.stickerTool} disabled={!shown} selected={mode === 'stickers'}
                  onPress={() => setMode(mode === 'stickers' ? 'move' : 'stickers')}
                />
                <ToolButton
                  icon="note" label={noteLabel}
                  onPress={() => {
                    setWriting(note);
                    setMode('note');
                  }}
                />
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
              <StickerTray colour={colour} onColour={setColour} onPick={stick} />
            </View>
          ) : (
            <View pointerEvents="box-none" style={[styles.bottom, { bottom }]}>
              <View>{mode === 'draw' && <Sizes chosen={brush} onPick={setBrush} />}</View>
              <Button
                theme={darkTheme} kind="primary" icon="check" label={strings.doodle.done}
                onPress={() => onDone({ note: note.trim() || null, doodle: result() })}
              />
            </View>
          )}
        </View>

        {mode === 'text' && typing && (
          <KeyboardAvoidingView behavior="padding" accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.dim]}>
            {/* Tapping beside the words puts them on. */}
            <Pressable testID="typing-background" accessible={false} style={StyleSheet.absoluteFill} onPress={typed} />
            {/* Always above the words, so there is a way out however long or large they are. */}
            <View style={[styles.typingTop, { paddingTop: top }]}>
              <ToolButton icon="text" label={`${strings.doodle.textStyle}: ${strings.doodle.textStyles[typing.mark.style]}`} onPress={nextStyle} />
              <ToolButton icon="check" label={strings.doodle.done} onPress={typed} />
            </View>
            <TypedText mark={typing.mark} width={shown!.width} onChange={(text) => change({ text })} />
            <View style={styles.typingColours}>
              <Colours chosen={typing.mark.colour} onPick={(next) => {
                setColour(next);
                change({ colour: next });
              }} />
            </View>
          </KeyboardAvoidingView>
        )}

        {mode === 'note' && (
          <KeyboardAvoidingView behavior="padding" accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.dim, styles.noteBox]}>
            <T variant="heading" color={darkTheme.text}>{noteLabel}</T>
            <Input
              autoFocus
              multiline
              maxLength={tuning.noteMaxLength}
              style={styles.noteInput}
              value={writing}
              onChangeText={setWriting}
              accessibilityLabel={strings.doodle.noteLabel}
            />
            <Button
              theme={darkTheme} kind="primary" label={strings.doodle.noteDone}
              // A note memory is nothing without its text.
              disabled={isNote && !writing.trim()}
              onPress={() => {
                setNote(writing);
                setMode('move');
              }}
            />
            <Button theme={darkTheme} label={strings.common.cancel} onPress={() => setMode('move')} />
          </KeyboardAvoidingView>
        )}
      </View>
    </Modal>
  );
}

/**
 * The words as they are typed, looking as they will on the picture, except that enlarged ones are
 * typed at normal size. The box keeps to the room between the buttons and the keyboard, and scrolls.
 */
function TypedText({ mark, width, onChange }: { mark: Caption; width: number; onChange: (text: string) => void }) {
  const [room, setRoom] = useState<number | null>(null);
  const font = captionFont({ style: mark.style, size: Math.min(100, mark.size) }, width);
  const look = captionLook(mark, font);
  const bar = mark.style === 'bar';
  return (
    <View
      testID="typing-room"
      pointerEvents="box-none"
      style={styles.typing}
      onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
    >
      <View style={[look.box, bar ? { width } : { maxWidth: width * 0.9, minWidth: 60 }]}>
        <TextInput
          autoFocus
          multiline
          allowFontScaling={false}
          maxLength={tuning.captionMaxLength}
          value={mark.text}
          onChangeText={onChange}
          selectionColor={darkTheme.sea}
          accessibilityLabel={strings.doodle.textLabel}
          // What is left for the box's own padding is at most one letter's height.
          style={[look.text, room !== null && { maxHeight: Math.max(font * 1.25, room - font) }]}
        />
      </View>
    </View>
  );
}

/** The largest size of the grid's shape that fits the space. */
function fitted(grid: Grid, area: Size) {
  const scale = Math.min(area.width / grid.width, area.height / grid.height);
  return { width: grid.width * scale, height: grid.height * scale };
}

/** What to show under the drawing, and its width over its height once that is known. */
function usePicture(paper: boolean, uri: string | null, video: boolean) {
  const [still, setStill] = useState<string | null>(null);
  // A video's first frame, or a library photo that wouldn't show as it is.
  const [wantsStill, setWantsStill] = useState(video);
  const [ratio, setRatio] = useState<number | null>(paper ? 1 : null);
  const [failed, setFailed] = useState(!paper && !uri);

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
  page: { flex: 1, backgroundColor: '#000' },
  stage: { flex: 1 },
  // Under the buttons in the top corners.
  words: { paddingHorizontal: 64, paddingTop: 64, paddingBottom: space.s },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  untouchable: { pointerEvents: 'none' },
  handle: { position: 'absolute', pointerEvents: 'none' },
  waiting: { position: 'absolute' },
  bin: { position: 'absolute', width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  binned: { transform: [{ scale: 1.25 }] },
  hidden: { opacity: 0 },
  topLeft: { position: 'absolute', left: space.s, flexDirection: 'row', gap: space.s },
  tools: { position: 'absolute', right: space.s, alignItems: 'center', gap: space.s },
  bottom: {
    position: 'absolute', left: space.s, right: space.s, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center',
  },
  full: { position: 'absolute', left: space.l, right: space.l, alignItems: 'center' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  dim: { backgroundColor: 'rgba(0,0,0,0.65)' },
  typingTop: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.s, zIndex: 1 },
  typing: { flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  typingColours: { alignItems: 'center', paddingVertical: space.s },
  noteBox: { justifyContent: 'center', padding: space.l, gap: space.s },
  noteInput: { minHeight: 110, maxHeight: 220, textAlignVertical: 'top' },
});
