import { useState } from 'react';
import { Alert, Modal, View } from 'react-native';

import { tuning } from '@/core/tuning';
import { FriendPicker } from '@/features/friends/FriendPicker';
import { FriendsSee } from '@/features/friends/FriendsSee';
import { useFriends, useGate } from '@/features/hooks';
import { WhereStep } from '@/features/saving/WhereStep';
import { friends, gate, placesChanged, shareMemory } from '@/services/app';
import { LockedError, type OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, darkTheme, Input, RoundButton, Sheet, space, T } from '@/ui';

const look = { size: 46, theme: darkTheme, background: darkTheme.raised };

/** Runs a change that needs the place to still be open. */
export function whileOpen(change: () => void) {
  try {
    change();
  } catch (error) {
    if (!(error instanceof LockedError)) throw error;
    Alert.alert(strings.look.lockedTitle, strings.memory.lockedNow);
  }
}

type Props = {
  memory: OpenMemory;
  /** The note changed. */
  onChanged?: (note: string | null) => void;
  /** Moved or deleted. */
  onGone: () => void;
};

export function MemoryActions(props: Props) {
  return props.memory.from ? <FriendsMemoryActions {...props} /> : <OwnMemoryActions {...props} />;
}

function FriendsMemoryActions({ memory, onGone }: Props) {
  function confirmReport() {
    Alert.alert(strings.share.reportTitle, strings.share.reportBody, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.share.report,
        style: 'destructive',
        onPress: () => void friends.report(memory).then(onGone, () => Alert.alert(strings.friends.failed)),
      },
    ]);
  }
  return (
    <View style={{ flexDirection: 'row' }}>
      <RoundButton {...look} icon="flag" label={strings.share.report} onPress={confirmReport} />
    </View>
  );
}

function PlaceName({ placeID }: { placeID: string }) {
  const place = useGate().places.find((p) => p.id === placeID);
  if (!place) return null;
  return (
    <FriendsSee
      places={[{ key: placeID, name: place.name }]}
      onRename={(_, name) => {
        gate.renamePlace(placeID, name);
        placesChanged();
      }}
    />
  );
}

function OwnMemoryActions({ memory, onChanged, onGone }: Props) {
  const { overview } = useFriends();
  const people = overview?.friends ?? [];
  const [sharing, setSharing] = useState<string[] | null>(null);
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
        icon="pencil"
        label={memory.note ? strings.memory.editNote : strings.memory.addNote}
        onPress={() => setNote(memory.note ?? '')}
      />
      {people.length > 0 && (
        <RoundButton
          {...look}
          icon="friends"
          label={strings.share.edit}
          onPress={() => setSharing(friends.sharedWith(memory.id))}
        />
      )}
      <RoundButton {...look} icon="place" label={strings.memory.move} onPress={() => setMoving(true)} />
      <RoundButton {...look} tint={darkTheme.danger} icon="trash" label={strings.memory.delete} onPress={confirmDelete} />

      <Sheet visible={note !== null} onClose={() => setNote(null)}>
        <T variant="heading">{memory.note ? strings.memory.editNote : strings.memory.addNote}</T>
        <Input
          autoFocus
          multiline
          maxLength={tuning.noteMaxLength}
          style={{ minHeight: 110, textAlignVertical: 'top' }}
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
              placesChanged();
              onChanged?.(text.trim() || null);
            });
          }}
        />
      </Sheet>
      <Sheet visible={sharing !== null} onClose={() => setSharing(null)}>
        <T variant="heading">{strings.share.edit}</T>
        <T dim>{strings.share.editBody}</T>
        <FriendPicker people={people} chosen={sharing ?? []} onChange={setSharing} />
        {sharing && sharing.length > 0 && <PlaceName placeID={memory.placeID} />}
        <Button
          kind="primary"
          label={strings.common.save}
          onPress={() => {
            shareMemory(memory.id, sharing ?? []);
            setSharing(null);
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
