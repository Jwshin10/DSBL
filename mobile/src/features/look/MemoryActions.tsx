import { useContext, useRef, useState } from 'react';
import { Alert, Modal, View } from 'react-native';

import type { Person } from '@/core/friends';
import { MemoryEditor, type Edit } from '@/features/editor/MemoryEditor';
import { FriendPicker } from '@/features/friends/FriendPicker';
import { useFriends, useGate } from '@/features/hooks';
import { PlaceNames } from '@/features/saving/PlaceNames';
import { RenamePlace } from '@/features/saving/RenamePlace';
import { WhereStep } from '@/features/saving/WhereStep';
import { friends, gate, moveMemories, placesChanged, shareMemory } from '@/services/app';
import type { ShareState } from '@/services/friends';
import { LockedError, type OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, darkTheme, RoundButton, Sheet, space, T } from '@/ui';

import { HoldPage } from './holdPage';

const look = { size: 46, theme: darkTheme, background: darkTheme.raised };

/** Runs a change that needs the place to still be open. Otherwise says why it can't be made. */
export function whileOpen(change: () => void, title: string = strings.look.lockedTitle, body: string = strings.memory.lockedNow) {
  try {
    change();
  } catch (error) {
    if (!(error instanceof LockedError)) throw error;
    Alert.alert(title, body);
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

/** The words for who can open a memory. Null if there is nothing true to say. */
function shareLine(state: ShareState | null, people: readonly Person[]): string | null {
  const who = (ids: readonly string[]) =>
    strings.share.who(people.filter((p) => ids.includes(p.id)).map((p) => p.username));
  if (!state) return people.length > 0 ? strings.share.onlyYou : null;
  const chosen = who(state.people);
  const removed = who(state.removing);
  if (state.status === 'stopping') return strings.share.stillStopping(removed);
  if (!chosen) return null;
  // Someone who can still open it matters more than what has yet to arrive.
  if (removed) return strings.share.stillStoppingFor(chosen, removed);
  if (state.status === 'sent') return strings.share.sharedWith(chosen);
  if (state.status === 'waiting') {
    const has = who(state.has);
    if (!has) return strings.share.notSent(chosen);
    const missing = who(state.people.filter((id) => !state.has.includes(id)));
    return missing ? strings.share.notSentTo(has, missing) : strings.share.changeNotSent(has);
  }
  return strings.share[state.status](chosen);
}

function OwnMemoryActions({ memory, onChanged, onGone }: Props) {
  const { overview } = useFriends();
  const people = overview?.friends ?? [];
  const line = overview && shareLine(friends.shareState(memory.id), people);
  const [sharing, setSharing] = useState<string[] | null>(null);
  const [placing, setPlacing] = useState(false);
  const [moving, setMoving] = useState(false);
  const [editing, setEditing] = useState(false);
  const holdPage = useContext(HoldPage);
  /** Opens the map once the sheet is gone. */
  const moveNext = useRef(false);

  function edit(open: boolean) {
    setEditing(open);
    holdPage(open);
  }

  function saveEdit({ note, doodle }: Edit) {
    edit(false);
    const noteChanged = note !== memory.note;
    const doodleChanged = doodle !== memory.doodle;
    if (!noteChanged && !doodleChanged) return;
    whileOpen(() => {
      if (noteChanged) gate.setNote(memory.id, note ?? '');
      if (doodleChanged) gate.setDoodle(memory.id, doodle);
      placesChanged();
      onChanged?.({ note, doodle });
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
    <View pointerEvents="box-none" style={{ gap: space.s }}>
      {line && (
        <Button
          theme={darkTheme}
          icon="friends"
          label={line}
          hint={strings.share.edit}
          style={{ alignSelf: 'flex-start' }}
          onPress={() => setSharing(friends.sharedWith(memory.id))}
        />
      )}
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <RoundButton {...look} icon="pencil" label={strings.doodle.edit(memory.kind)} onPress={() => edit(true)} />
        <RoundButton {...look} icon="place" label={strings.memory.place} onPress={() => setPlacing(true)} />
        <RoundButton {...look} tint={darkTheme.danger} icon="trash" label={strings.memory.delete} onPress={confirmDelete} />

        {editing && <MemoryEditor memory={memory} onDone={saveEdit} onCancel={() => edit(false)} />}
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
            if (moveNext.current) setMoving(true);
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
        <Modal visible={moving} animationType="slide" onRequestClose={() => setMoving(false)}>
          <WhereStep
            title={strings.memory.moveTitle}
            start={gate.getSnapshot().places.find((p) => p.id === memory.placeID)?.coordinate}
            onClose={() => setMoving(false)}
            onPick={(spot) => {
              setMoving(false);
              whileOpen(() => {
                moveMemories([memory.id], spot);
                onGone();
              });
            }}
          />
        </Modal>
      </View>
    </View>
  );
}
