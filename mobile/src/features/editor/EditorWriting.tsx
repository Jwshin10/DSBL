import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { textStyles, type Caption, type TextStyle } from '@/core/doodle';
import { tuning } from '@/core/tuning';
import { strings } from '@/strings';
import { Button, darkTheme, Input, space, T } from '@/ui';
import { captionFont, captionLook } from '@/ui/pixel/DoodleLayer';

import { Colours, ToolButton } from './EditorTools';

/** Typing words over the picture. It holds them, so a letter doesn't redraw the picture and the tools. */
export function CaptionBox({
  start, top, width, middle, onStyle, onColour, onDone,
}: {
  /** The text as it is now. */
  start: Caption;
  top: number;
  /** The picture's, in points. */
  width: number;
  /** The picture's middle column of cells, where a bar always is. */
  middle: number;
  onStyle: (style: TextStyle) => void;
  onColour: (colour: number) => void;
  onDone: (mark: Caption) => void;
}) {
  const [mark, setMark] = useState(start);
  const done = () => onDone(mark);

  function nextStyle() {
    const style = textStyles[(textStyles.indexOf(mark.style) + 1) % textStyles.length]!;
    onStyle(style);
    setMark({ ...mark, style, ...(style === 'bar' && { at: { x: middle, y: mark.at.y }, size: 100, turn: 0 }) });
  }

  const recolour = useCallback((colour: number) => {
    onColour(colour);
    setMark((now) => ({ ...now, colour }));
  }, [onColour]);

  return (
    <KeyboardAvoidingView behavior="padding" accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.dim]}>
      {/* Tapping beside the words puts them on. */}
      <Pressable testID="typing-background" accessible={false} style={StyleSheet.absoluteFill} onPress={done} />
      {/* Always above the words, so there is a way out however long or large they are. */}
      <View style={[styles.top, { paddingTop: top }]}>
        <ToolButton icon="text" label={`${strings.doodle.textStyle}: ${strings.doodle.textStyles[mark.style]}`} onPress={nextStyle} />
        <ToolButton icon="check" label={strings.doodle.done} onPress={done} />
      </View>
      <TypedText mark={mark} width={width} onChange={(text) => setMark((now) => ({ ...now, text }))} />
      <View style={styles.colours}>
        <Colours chosen={mark.colour} onPick={recolour} />
      </View>
    </KeyboardAvoidingView>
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

/** Writing the memory's note, over the picture. Like `CaptionBox`, it holds what is typed. */
export function NoteBox({
  label, start, required, onDone, onCancel,
}: {
  label: string;
  start: string;
  required: boolean;
  onDone: (note: string) => void;
  onCancel: () => void;
}) {
  const [writing, setWriting] = useState(start);
  return (
    <KeyboardAvoidingView behavior="padding" accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.dim, styles.note]}>
      <T variant="heading" color={darkTheme.text}>{label}</T>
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
        disabled={required && !writing.trim()}
        onPress={() => onDone(writing)}
      />
      <Button theme={darkTheme} label={strings.common.cancel} onPress={onCancel} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(0,0,0,0.65)' },
  top: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.s, zIndex: 1 },
  typing: { flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  colours: { alignItems: 'center', paddingVertical: space.s },
  note: { justifyContent: 'center', padding: space.l, gap: space.s },
  noteInput: { minHeight: 110, maxHeight: 220, textAlignVertical: 'top' },
});
