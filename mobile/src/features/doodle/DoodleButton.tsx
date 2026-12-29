import { useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Preview } from '@/features/saving/Preview';
import { strings } from '@/strings';
import { Button, Icon, PixelFrame, space, T, useTheme, type Theme } from '@/ui';
import { DoodleLayer } from '@/ui/pixel/DoodleLayer';

import { DoodleEditor } from './DoodleEditor';

/** Opens the editor and hands back what was drawn. */
export function DoodleButton({
  uri, video, doodle, onChange, onOpenChange, theme,
}: {
  /** The picture: a file or a library address. Null for a note's sheet of paper. */
  uri: string | null;
  video?: boolean;
  doodle: string | null;
  onChange: (doodle: string | null) => void;
  /** While the editor covers the screen, so what plays underneath can stop. */
  onOpenChange?: (open: boolean) => void;
  theme?: Theme;
}) {
  const [open, setOpen] = useState(false);
  function show(next: boolean) {
    setOpen(next);
    onOpenChange?.(next);
  }
  return (
    <>
      <Button
        theme={theme}
        icon="draw"
        label={doodle ? strings.doodle.change : uri === null ? strings.doodle.drawNote : strings.doodle.draw}
        onPress={() => {
          Keyboard.dismiss();
          show(true);
        }}
      />
      {open && (
        <DoodleEditor
          uri={uri}
          video={video}
          initial={doodle}
          onDone={(next) => {
            show(false);
            onChange(next);
          }}
          onCancel={() => show(false)}
        />
      )}
    </>
  );
}

export type Drawable = { key: string; uri: string; kind: 'photo' | 'video' };

/**
 * The same for pictures chosen together. One that hasn’t been drawn on gets the button; otherwise a
 * row of them, showing what was drawn, to pick from.
 */
export function DoodleStrip({
  items, doodles, onChange,
}: {
  items: readonly Drawable[];
  /** By key. */
  doodles: ReadonlyMap<string, string>;
  onChange: (key: string, doodle: string | null) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  if (items.length === 0) return null;
  const [first] = items;
  if (items.length === 1 && !doodles.has(first!.key)) {
    return (
      <DoodleButton
        key={first!.key}
        uri={first!.uri}
        video={first!.kind === 'video'}
        doodle={doodles.get(first!.key) ?? null}
        onChange={(next) => onChange(first!.key, next)}
      />
    );
  }
  const editing = items.find((item) => item.key === open);
  return (
    <View style={{ gap: space.s }}>
      <T dim variant="small">{items.length === 1 ? strings.doodle.tapToChange : strings.doodle.drawOnAny}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>
        {items.map((item, i) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={strings.doodle.drawOn(item.kind, i + 1)}
            accessibilityState={{ selected: doodles.has(item.key) }}
            onPress={() => {
              Keyboard.dismiss();
              setOpen(item.key);
            }}
            style={[styles.tile, { borderColor: theme.line }]}
          >
            <Preview uri={item.uri} kind={item.kind} style={StyleSheet.absoluteFill} />
            <DoodleLayer doodle={doodles.get(item.key)} fit="cover" />
            {/* A tick once it has been drawn on, a pencil until then. */}
            <View style={styles.badge}>
              <PixelFrame fill={theme.surface} line={theme.line} />
              <Icon name={doodles.has(item.key) ? 'check' : 'draw'} size={16} />
            </View>
          </Pressable>
        ))}
      </ScrollView>
      {editing && (
        <DoodleEditor
          uri={editing.uri}
          video={editing.kind === 'video'}
          initial={doodles.get(editing.key) ?? null}
          onDone={(next) => {
            setOpen(null);
            onChange(editing.key, next);
          }}
          onCancel={() => setOpen(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: 88, height: 88, borderWidth: 2, overflow: 'hidden' },
  badge: { position: 'absolute', right: 4, bottom: 4, width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
});
