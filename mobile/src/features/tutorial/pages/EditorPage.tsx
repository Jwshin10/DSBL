import { StyleSheet, View } from 'react-native';

import type { Doodle } from '@/core/doodle';
import { ToolButton } from '@/features/editor/EditorTools';
import { strings } from '@/strings';
import { Button, darkTheme, space } from '@/ui';
import { DoodleLayer } from '@/ui/pixel/DoodleLayer';

import { PixelPicture } from '../PixelPicture';
import { Spot } from '../Stage';

const nothing = () => {};

/** What has been put on the picture, on a grid of its shape. */
const doodle: Doodle = {
  width: 96,
  height: 128,
  marks: [
    { kind: 'sticker', sticker: 'heart', colour: 7, brush: 0, at: { x: 22, y: 27 }, turn: -12 },
    { kind: 'text', text: strings.tutorial.sample.caption, style: 'label', colour: 0, at: { x: 36, y: 44 }, size: 130, turn: -6 },
  ],
};

/** The editor, with the tools where they are on a phone. */
export function EditorPage() {
  return (
    <View style={styles.page}>
      <View style={styles.picture}>
        <PixelPicture scene="harbour" />
        <DoodleLayer doodle={doodle} />
      </View>
      {/* One part, as undo is on the other side. */}
      <Spot id="draw" style={styles.tools}>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <ToolButton icon="close" label={strings.doodle.cancel} onPress={nothing} />
          <ToolButton icon="undo" label={strings.doodle.undo} onPress={nothing} />
        </View>
        <View style={{ gap: space.s }}>
          <ToolButton icon="text" label={strings.doodle.addText} onPress={nothing} />
          <ToolButton icon="draw" label={strings.doodle.drawTool} onPress={nothing} />
          <ToolButton icon="sticker" label={strings.doodle.stickerTool} onPress={nothing} />
          <ToolButton icon="note" label={strings.memory.addNote} onPress={nothing} />
        </View>
      </Spot>
      <View style={styles.done}>
        <Button theme={darkTheme} kind="primary" icon="check" label={strings.doodle.done} onPress={nothing} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, minHeight: 340, backgroundColor: '#000', justifyContent: 'center' },
  picture: { width: '100%', aspectRatio: 3 / 4 },
  tools: {
    position: 'absolute', left: space.s, right: space.s, top: space.s,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
  },
  done: { position: 'absolute', right: space.s, bottom: space.s },
});
