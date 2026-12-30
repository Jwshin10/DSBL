import { useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

import { inSight, shownAt } from '@/core/glows';
import { atSpot } from '@/core/unlock';
import { useData } from '@/features/hooks';
import { RenamePlace } from '@/features/saving/RenamePlace';
import { SealPicker } from '@/features/saving/SealPicker';
import { friends, gate, placesChanged, settings } from '@/services/app';
import { openDirections } from '@/services/native/system';
import type { PlaceView } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, Sheet, T } from '@/ui';
import { formatDistance } from '@/ui/format';

/** What can be known and done about a place without opening it. */
export function PlaceSheet({ place, onClose }: { place: PlaceView | null; onClose: () => void }) {
  const router = useRouter();
  const next = useRef<Href | null>(null);
  // Keeps its content while it slides away.
  const [shown, setShown] = useState(place);
  if (place && place !== shown) setShown(place);
  return (
    <Sheet
      visible={place !== null}
      onClose={onClose}
      onClosed={() => {
        if (next.current) router.push(next.current);
        next.current = null;
      }}
    >
      {shown && (
        <Content
          key={shown.id}
          place={shown}
          onClose={onClose}
          onGo={(to) => {
            next.current = to;
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}

function Content({
  place, onClose, onGo,
}: { place: PlaceView; onClose: () => void; onGo: (to: Href) => void }) {
  const [renaming, setRenaming] = useState(false);
  const [sealing, setSealing] = useState(false);
  const glowFar = useData(() => settings.get('glowFar'));
  const title = place.name ?? strings.common.unnamedPlace;
  // Time only ever ends this, so a "no" holds until the memories change. Not asked again with every fix.
  const [notFixableWith, setNotFixableWith] = useState<number | null>(null);
  const ask = !place.friend && notFixableWith !== place.memoryCount;
  const fixable = ask && gate.correctable().some((m) => m.placeID === place.id);
  if (ask && !fixable) setNotFixableWith(place.memoryCount);

  function confirmDelete() {
    Alert.alert(strings.place.deleteTitle(title), strings.place.deleteBody(place.memoryCount), [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.place.delete,
        style: 'destructive',
        onPress: () => {
          onClose();
          gate.deletePlace(place.id);
          placesChanged();
        },
      },
    ]);
  }

  function confirmRemove(friend: string) {
    Alert.alert(strings.place.removeTitle(title), strings.place.removeBody(friend), [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.place.remove,
        style: 'destructive',
        onPress: () => {
          onClose();
          friends.hidePlace(place.id).catch(() => Alert.alert(strings.friends.failed));
        },
      },
    ]);
  }

  if (renaming) {
    return (
      <RenamePlace
        name={place.name}
        onSave={(name) => {
          gate.renamePlace(place.id, name);
          placesChanged();
          setRenaming(false);
        }}
        onCancel={() => setRenaming(false)}
      />
    );
  }

  if (sealing) {
    return (
      <>
        <T variant="heading">{strings.seal.choose}</T>
        <SealPicker
          chosen={place.seal}
          onPick={(seal) => {
            gate.setSeal(place.id, seal);
            setSealing(false);
          }}
        />
        <Button
          label={strings.seal.none}
          selected={place.seal === null}
          onPress={() => {
            gate.setSeal(place.id, null);
            setSealing(false);
          }}
        />
        <Button kind="plain" label={strings.common.cancel} onPress={() => setSealing(false)} />
      </>
    );
  }

  return (
    <>
      <T variant="heading">{title}</T>
      <T dim>
        {[
          strings.common.memories(place.memoryCount),
          place.distance !== null && strings.map.away(formatDistance(place.distance)),
        ]
          .filter(Boolean)
          .join(' · ')}
      </T>
      {place.friend && <T dim>{strings.place.sharedBy(place.friend.username)}</T>}
      <T dim>{place.open ? strings.place.open : place.friend ? strings.place.lockedFriend : strings.place.locked}</T>
      {atSpot(place) && <T dim>{strings.look.checking}</T>}
      {inSight(place) ? (
        <Button
          kind="primary"
          icon="camera"
          label={strings.map.lookAround}
          onPress={() => onGo('/look')}
        />
      ) : (
        <Button
          kind="primary"
          icon="here"
          label={glowFar ? strings.place.directionsToArea : strings.place.directions}
          onPress={() => openDirections(shownAt(place, glowFar))}
        />
      )}
      {place.friend ? (
        <Button kind="danger" icon="trash" label={strings.place.remove} onPress={() => confirmRemove(place.friend!.username)} />
      ) : (
        <>
          <Button icon="pencil" label={strings.place.rename} onPress={() => setRenaming(true)} />
          <Button
            icon={place.seal ? `seal-${place.seal}` : 'seal-heart'}
            label={strings.seal.change}
            onPress={() => setSealing(true)}
          />
          {fixable && (
            <Button
              icon="place"
              label={strings.place.wrongLocation}
              onPress={() => onGo('/correct')}
            />
          )}
          <Button kind="danger" icon="trash" label={strings.place.delete} onPress={confirmDelete} />
        </>
      )}
    </>
  );
}
