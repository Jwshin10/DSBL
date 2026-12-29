import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Alert, View } from 'react-native';

import type { Avatar as Looks } from '@/core/avatar';
import { ABOUT_LIMIT, type Friend } from '@/core/friends';
import { useFriends, useOwnMemoryCount } from '@/features/hooks';
import { mapFocus } from '@/features/map/focus';
import { friends, gate } from '@/services/app';
import type { Overview, SharedPlace } from '@/services/friends';
import { strings } from '@/strings';
import { Avatar, Button, Input, RoundButton, Screen, Section, space, T, useTheme } from '@/ui';
import { formatDistance, formatMonth } from '@/ui/format';

import { looksOf } from './looks';
import { ChooseUsername } from './SignIn';
import { useTask } from './useTask';

const s = strings.profile;

/** Like `useOwnMemoryCount`: a number, so a new location doesn't redraw the profile. */
const useOwnPlaceCount = () =>
  useSyncExternalStore(gate.subscribe, () => gate.getSnapshot().places.filter((p) => !p.friend).length);

/**
 * The places, for a friend's profile, which is drawn again when what it says about them would change
 * and not on every location fix. Distances are left out: `PlaceDetails` follows its own.
 */
function useProfilePlaces(friendID: string, sharedByYou: readonly SharedPlace[]) {
  useSyncExternalStore(gate.subscribe, () => {
    const { places } = gate.getSnapshot();
    const own = new Map(places.filter((p) => !p.friend).map((p) => [p.id, p.name]));
    return JSON.stringify([
      places
        .filter((p) => p.friend?.id === friendID)
        .map((p) => [p.id, p.name, p.memoryCount]),
      // Missing and unnamed places read differently: only one of them is listed.
      sharedByYou.map(({ placeID }) => [own.has(placeID), own.get(placeID)]),
    ]);
  });
  return gate.getSnapshot().places;
}

/** How many memories and how far. Apart, so that walking redraws this line and nothing else. */
function PlaceDetails({ placeID, memoryCount }: { placeID: string; memoryCount: number }) {
  const away = useSyncExternalStore(gate.subscribe, () => {
    const distance = gate.getSnapshot().places.find((p) => p.id === placeID)?.distance;
    return distance == null ? null : strings.map.away(formatDistance(distance));
  });
  return <T dim variant="small">{[strings.common.memories(memoryCount), away].filter(Boolean).join(' · ')}</T>;
}

/** The user's own profile or, with an ID, a friend's. Nobody else has one that can be opened. */
export function ProfileScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const state = useFriends();
  const { overview } = state;
  const friend = id ? overview?.friends.find((f) => f.id === id) : undefined;
  const looks = looksOf(state, id ?? null);

  // Either of them ended the friendship.
  const gone = Boolean(id && overview && !friend);
  useEffect(() => {
    if (gone && router.canGoBack()) router.back();
  }, [gone, router]);

  if (!overview?.username || !looks) return <Redirect href="/friends" />;
  if (friend) return <FriendProfile friend={friend} looks={looks} />;
  return id ? <Screen>{null}</Screen> : <OwnProfile overview={overview} username={overview.username} looks={looks} />;
}

function Header({ looks, name, about, children }: { looks: Looks; name: string; about?: string | null; children?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', gap: space.s, paddingTop: space.s }}>
      <Avatar avatar={looks} size={144} />
      <T variant="title" center>{name}</T>
      {about && <T center>{about}</T>}
      {children}
    </View>
  );
}

function OwnProfile({ overview, username, looks }: { overview: Overview; username: string; looks: Looks }) {
  const router = useRouter();
  const memories = useOwnMemoryCount();
  const ownPlaces = useOwnPlaceCount();
  const [editing, setEditing] = useState<'name' | 'about' | null>(null);
  const [about, setAbout] = useState('');
  const { busy, message, run } = useTask();
  if (editing === 'name') return <ChooseUsername current={username} onDone={() => setEditing(null)} />;

  // Missing until the server has had its update.
  const canEdit = overview.avatar !== undefined;
  return (
    <Screen>
      <Header looks={looks} name={username} about={editing ? null : overview.about} />
      {editing === 'about' ? (
        <View style={{ gap: space.s }}>
          <Input
            autoFocus multiline value={about} onChangeText={setAbout} maxLength={ABOUT_LIMIT}
            placeholder={s.aboutPlaceholder} accessibilityLabel={s.aboutPlaceholder} style={{ minHeight: 96 }}
          />
          <T dim variant="small">{s.aboutLeft(ABOUT_LIMIT - about.length)}</T>
          {message && <T dim accessibilityLiveRegion="polite">{message}</T>}
          <Button
            kind="primary" label={strings.common.save} busy={busy}
            onPress={() => void run(async () => {
              if ((await friends.setAbout(about)) === 'rude') return strings.friends.rude;
              setEditing(null);
            })}
          />
          <Button kind="plain" label={strings.common.cancel} disabled={busy} onPress={() => setEditing(null)} />
        </View>
      ) : (
        <View style={{ gap: space.s }}>
          {canEdit ? (
            <>
              <Button icon="person" label={s.changeAvatar} onPress={() => router.push('/avatar')} />
              <Button
                icon="pencil" label={overview.about ? s.editAbout : s.addAbout}
                onPress={() => {
                  setAbout(overview.about ?? '');
                  setEditing('about');
                }}
              />
            </>
          ) : (
            <T dim center>{s.needsServer}</T>
          )}
          <Button label={strings.friends.changeUsername} onPress={() => setEditing('name')} />
        </View>
      )}
      <Section title={s.yours}>
        <T>{s.yourMemories(memories, ownPlaces)}</T>
        <T>{s.friends(overview.friends.length)}</T>
        <T dim variant="small">{s.whoSees}</T>
      </Section>
    </Screen>
  );
}

function FriendProfile({ friend, looks }: { friend: Friend; looks: Looks }) {
  const theme = useTheme();
  const router = useRouter();
  const { busy, message, run } = useTask();
  const name = friend.username;
  const state = useFriends();
  // Read again when something is shared, taken back or sent, not on every location fix.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sharedByYou = useMemo(() => friends.sharedPlaces(friend.id), [state, friend.id]);
  const places = useProfilePlaces(friend.id, sharedByYou);
  const shared = places.filter((p) => p.friend?.id === friend.id);
  const yours = sharedByYou.flatMap((entry) => {
    const place = places.find((p) => !p.friend && p.id === entry.placeID);
    return place ? [{ ...entry, name: place.name ?? strings.common.unnamedPlace }] : [];
  });

  const mapButton = (placeID: string, place: string) => (
    <RoundButton
      icon="pin" size={40} background={theme.raised} label={s.showOnMap(place)}
      onPress={() => {
        router.dismissAll();
        mapFocus.show(placeID);
      }}
    />
  );

  function confirm(title: string, body: string, yes: string, work: () => Promise<void>) {
    Alert.alert(title, body, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: yes, style: 'destructive', onPress: () => void run(work) },
    ]);
  }

  return (
    <Screen>
      <Header looks={looks} name={name} about={friend.about}>
        {friend.since !== undefined && <T dim center>{s.since(formatMonth(friend.since))}</T>}
      </Header>
      <Section title={s.shared}>
        {shared.length === 0 && <T dim>{s.nothingShared(name)}</T>}
        {shared.map((p) => {
          const place = p.name ?? strings.common.unnamedPlace;
          return (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <View style={{ flex: 1 }}>
                <T>{place}</T>
                <PlaceDetails placeID={p.id} memoryCount={p.memoryCount} />
              </View>
              {mapButton(p.id, place)}
            </View>
          );
        })}
      </Section>
      <Section title={s.sharedByYou}>
        {yours.length === 0 && <T dim>{s.nothingSharedByYou(name)}</T>}
        {yours.map((p) => (
          <View key={p.placeID} style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <View style={{ flex: 1 }}>
                <T>{p.name}</T>
                {p.count > 0 && <T dim variant="small">{strings.common.memories(p.count)}</T>}
                {p.stopping > 0 && <T dim variant="small" accessibilityLiveRegion="polite">{s.stopping(p.stopping)}</T>}
              </View>
              {mapButton(p.placeID, p.name)}
            </View>
            {p.count > 0 && (
              <Button
                label={s.stop} hint={s.stopHint(p.name)} disabled={busy}
                onPress={() => confirm(s.stopTitle(p.name), s.stopBody(name), s.stop, async () => friends.stopSharing(friend.id, p.placeID))}
              />
            )}
          </View>
        ))}
        {yours.filter((p) => p.count > 0).length > 1 && (
          <Button
            kind="danger" label={s.stopAll} disabled={busy}
            onPress={() => confirm(s.stopAllTitle(name), s.stopBody(name), s.stopAll, async () => friends.stopSharing(friend.id))}
          />
        )}
      </Section>
      {message && <T dim center accessibilityLiveRegion="polite">{message}</T>}
      <View style={{ gap: space.s }}>
        <Button
          kind="danger" label={strings.friends.remove} disabled={busy}
          onPress={() => confirm(strings.friends.removeTitle(name), strings.friends.removeBody, strings.friends.remove, () => friends.removeFriend(friend.id))}
        />
        <Button
          kind="danger" label={strings.friends.block} disabled={busy}
          onPress={() => confirm(strings.friends.blockTitle(name), strings.friends.blockBody, strings.friends.block, () => friends.block(friend.id))}
        />
      </View>
    </Screen>
  );
}
