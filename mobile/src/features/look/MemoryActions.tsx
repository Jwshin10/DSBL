import { StatusBar } from 'expo-status-bar';
import { useContext, useRef, useState } from 'react';
import { Alert, Modal, View } from 'react-native';

import { tuning } from '@/core/tuning';
import { DoodleEditor } from '@/features/doodle/DoodleEditor';
import { FriendPicker } from '@/features/friends/FriendPicker';
import { useFriends, useGate } from '@/features/hooks';
import { PlaceNames } from '@/features/saving/PlaceNames';
import { RenamePlace } from '@/features/saving/RenamePlace';
import { WhereStep } from '@/features/saving/WhereStep';
import { friends, gate, moveMemories, placesChanged, shareMemory } from '@/services/app';
import { LockedError, type OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, darkTheme, Input, RoundButton, Sheet, space, T } from '@/ui';

import { HoldPage } from './holdPage';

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
  /** The note or the drawing changed. */
  onChanged?: (change: Partial<Pick<OpenMemory, 'note' | 'doodle'>>) => void;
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
    <PlaceNames
      shared
      places={[{ key: placeID, name: place.name }]}
      onRename={(_, name) => rename(placeID, name)}
    />
  );
}

/** Allowed wherever the user is, as on the map. */
function rename(placeID: string, name: string) {
  gate.renamePlace(placeID, name);
  placesChanged();
}

/** Renames the place a memory is at, or moves the memory to another. */
function PlaceChoices({ placeID, onClose, onMove }: { placeID: string; onClose: () => void; onMove: () => void }) {
  const name = useGate().places.find((p) => p.id === placeID)?.name ?? null;
  const [renaming, setRenaming] = useState(false);
  if (renaming) {
    return (
      <RenamePlace
        name={name}
        body={strings.place.renameBody}
        onSave={(name) => {
          rename(placeID, name);
          onClose();
        }}
        onCancel={() => setRenaming(false)}
      />
    );
  }
  return (
    <>
      <T variant="heading">{name ?? strings.common.unnamedPlace}</T>
      <Button icon="pencil" label={strings.place.rename} onPress={() => setRenaming(true)} />
      <Button icon="place" label={strings.place.moveMemory} onPress={onMove} />
    </>
  );
}

function OwnMemoryActions({ memory, onChanged, onGone }: Props) {
  const { overview } = useFriends();
  const people = overview?.friends ?? [];
  const [sharing, setSharing] = useState<string[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [moving, setMoving] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const holdPage = useContext(HoldPage);
  /** Opens the map once the sheet is gone. */
  const moveNext = useRef(false);

  function draw(open: boolean) {
    setDrawing(open);
    holdPage(open);
  }

  /** The map covers the page too. */
  function showMove(open: boolean) {
    setMoving(open);
    holdPage(open);
  }

  function saveDrawing(doodle: string | null) {
    draw(false);
    if (doodle === memory.doodle) return;
    whileOpen(() => {
      gate.setDoodle(memory.id, doodle);
      placesChanged();
      onChanged?.({ doodle });
    });
  }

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
      <RoundButton
        {...look}
        icon="draw"
        label={memory.doodle ? strings.doodle.change : memory.kind === 'note' ? strings.doodle.drawNote : strings.doodle.draw}
        onPress={() => draw(true)}
      />
      {people.length > 0 && (
        <RoundButton
          {...look}
          icon="friends"
          label={strings.share.edit}
          onPress={() => setSharing(friends.sharedWith(memory.id))}
        />
      )}
      <RoundButton {...look} icon="place" label={strings.memory.place} onPress={() => setPlacing(true)} />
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
              onChanged?.({ note: text.trim() || null });
            });
          }}
        />
      </Sheet>
      {drawing && (
        <DoodleEditor
          // A video's still stands in for it; a note has only its paper.
          uri={memory.kind === 'note' ? null : memory.kind === 'video' ? (memory.thumbnailUri ?? memory.mediaUri) : memory.mediaUri}
          video={memory.kind === 'video' && !memory.thumbnailUri}
          initial={memory.doodle}
          onDone={saveDrawing}
          onCancel={() => draw(false)}
        />
      )}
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
      <Sheet
        visible={placing}
        onClose={() => setPlacing(false)}
        onClosed={() => {
          if (moveNext.current) showMove(true);
          moveNext.current = false;
        }}
      >
        <PlaceChoices
          placeID={memory.placeID}
          onClose={() => setPlacing(false)}
          onMove={() => {
            moveNext.current = true;
            setPlacing(false);
          }}
        />
      </Sheet>
      <Modal visible={moving} animationType="slide" onRequestClose={() => showMove(false)}>
        {/* This page is paper in light mode, over a black one. */}
        <StatusBar style="auto" />
        <WhereStep
          title={strings.memory.moveTitle}
          start={gate.getSnapshot().places.find((p) => p.id === memory.placeID)?.coordinate}
          onClose={() => showMove(false)}
          onPick={(spot) => {
            showMove(false);
            whileOpen(() => {
              moveMemories([memory.id], spot);
              onGone();
            });
          }}
        />
      </Modal>
    </View>
  );
}
