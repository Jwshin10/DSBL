import { useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

import { foundBy } from '@/core/friends';
import { useFriends } from '@/features/hooks';
import { friends, gate, placesChanged } from '@/services/app';
import type { PlaceView } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, Input, Sheet, T } from '@/ui';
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
  const [name, setName] = useState<string | null>(null);
  const title = place.name ?? strings.common.unnamedPlace;
  const fixable = gate.correctable().some((m) => m.placeID === place.id);
  const { finds } = useFriends();
  const found = place.friend ? [] : foundBy(finds, place.id);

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

  if (name !== null) {
    return (
      <>
        <T variant="heading">{strings.place.rename}</T>
        <Input
          autoFocus
          value={name}
          onChangeText={setName}
          maxLength={80}
          accessibilityLabel={strings.place.renameLabel}
        />
        <Button
          kind="primary"
          label={strings.common.save}
          disabled={!name.trim()}
          onPress={() => {
            gate.renamePlace(place.id, name);
            placesChanged();
            setName(null);
          }}
        />
        <Button kind="plain" label={strings.common.cancel} onPress={() => setName(null)} />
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
      {place.friend && !place.open && <T dim>{strings.place.willKnow(place.friend.username)}</T>}
      {found.length > 0 && <T dim>{strings.place.foundBy(found)}</T>}
      {(place.open || place.near) && (
        <Button
          kind="primary"
          icon="camera"
          label={strings.map.lookAround}
          onPress={() => onGo('/look')}
        />
      )}
      {place.friend ? (
        <Button kind="danger" icon="trash" label={strings.place.remove} onPress={() => confirmRemove(place.friend!.username)} />
      ) : (
        <>
          <Button icon="pencil" label={strings.place.rename} onPress={() => setName(place.name ?? '')} />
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
