import { useState } from 'react';
import { Alert, Modal, TextInput, View } from 'react-native';

import { WhereStep } from '@/features/saving/WhereStep';
import { gate, placesChanged } from '@/services/app';
import { LockedError, type OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, darkTheme, inputStyle, RoundButton, Sheet, space, T, useTheme } from '@/ui';

const look = { size: 46, tint: darkTheme.text, background: darkTheme.raised };

/** Runs a change that needs the place to still be open. */
export function whileOpen(change: () => void) {
  try {
    change();
  } catch (error) {
    if (!(error instanceof LockedError)) throw error;
    Alert.alert(strings.look.lockedTitle, strings.memory.lockedNow);
  }
}

export function MemoryActions({
  memory, onChanged, onGone,
}: {
  memory: OpenMemory;
  /** The note changed. */
  onChanged?: (note: string | null) => void;
  /** Moved or deleted. */
  onGone: () => void;
}) {
  const theme = useTheme();
  const [note, setNote] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);

  function confirmDelete() {
    Alert.alert(
      strings.memory.deleteTitle,
      memory.kind === 'note' ? strings.memory.deleteNoteBody : strings.memory.deleteBody,
      [
        { text: strings.common.cancel, style: 'cancel' },
        {
          text: strings.memory.delete,
          style: 'destructive',
          onPress: () =>
            whileOpen(() => {
              gate.deleteMemory(memory.id);
              placesChanged();
              onGone();
            }),
        },
      ],
    );
  }

  return (
    <View style={{ flexDirection: 'row', gap: space.m }}>
      <RoundButton
        {...look}
        icon="square.and.pencil"
        label={memory.note ? strings.memory.editNote : strings.memory.addNote}
        onPress={() => setNote(memory.note ?? '')}
      />
      <RoundButton {...look} icon="mappin.and.ellipse" label={strings.memory.move} onPress={() => setMoving(true)} />
      <RoundButton {...look} tint={darkTheme.danger} icon="trash" label={strings.memory.delete} onPress={confirmDelete} />

      <Sheet visible={note !== null} onClose={() => setNote(null)}>
        <T variant="heading">{memory.note ? strings.memory.editNote : strings.memory.addNote}</T>
        <TextInput
          autoFocus
          multiline
          style={[inputStyle(theme), { minHeight: 110, textAlignVertical: 'top' }]}
          value={note ?? ''}
          onChangeText={setNote}
          accessibilityLabel={strings.capture.noteOptional}
        />
        <Button
          kind="primary"
          label={strings.common.save}
          // A note memory is nothing without its text.
          disabled={memory.kind === 'note' && !note?.trim()}
          onPress={() => {
            const text = note ?? '';
            setNote(null);
            whileOpen(() => {
              gate.setNote(memory.id, text);
              onChanged?.(text.trim() || null);
            });
          }}
        />
      </Sheet>
      <Modal visible={moving} animationType="slide" onRequestClose={() => setMoving(false)}>
        <WhereStep
          title={strings.memory.moveTitle}
          start={gate.getSnapshot().places.find((p) => p.id === memory.placeID)?.coordinate}
          onClose={() => setMoving(false)}
          onPick={(spot) => {
            setMoving(false);
            whileOpen(() => {
              gate.moveMemories([memory.id], spot.at, spot.name);
              placesChanged();
              onGone();
            });
          }}
        />
      </Modal>
    </View>
  );
}
