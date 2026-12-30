import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { avatarOf } from '@/core/avatar';
import type { Person } from '@/core/friends';
import { useAppActive, useAskForLocation, useFriends } from '@/features/hooks';
import { friends } from '@/services/app';
import { TooManySpotsError } from '@/services/friends';
import { location } from '@/services/native/location';
import { strings } from '@/strings';
import { Avatar, Button, Card, Screen, space, T } from '@/ui';

import { useTask } from './useTask';

const s = strings.friends;
/** The server forgets people it hasn't heard from for 30 seconds. */
const LOOK_EVERY = 8000;

/** People close by with this screen open. Only while it is open is a position sent. */
export function NearbyScreen() {
  const active = useAppActive();
  const { overview } = useFriends();
  const signedIn = Boolean(overview?.username);
  const [people, setPeople] = useState<Person[]>([]);
  const [state, setState] = useState<'looking' | 'noLocation' | 'failed' | 'tooMany'>('looking');
  const { busy, message, run } = useTask();

  useAskForLocation();

  useEffect(() => {
    if (!active || !signedIn) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = Promise.resolve();
    async function look() {
      const fix = location.currentFix();
      try {
        const found = fix && (await friends.nearby(fix));
        if (gone) return;
        if (found) setPeople(found);
        setState(found ? 'looking' : 'noLocation');
      } catch (error) {
        if (!gone) setState(error instanceof TooManySpotsError ? 'tooMany' : 'failed');
      }
      // Sooner while there is no location yet.
      if (!gone) timer = setTimeout(start, fix ? LOOK_EVERY : 1500);
    }
    function start() {
      last = look();
    }
    start();
    return () => {
      gone = true;
      clearTimeout(timer);
      // After the last request, so a late one can't leave the user listed.
      last.then(() => friends.stopNearby()).catch(() => undefined);
    };
  }, [active, signedIn]);

  function askToBlock(p: Person) {
    Alert.alert(s.blockTitle(p.username), s.blockStrangerBody, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: s.block, style: 'destructive', onPress: () => void run(() => friends.block(p.id)) },
    ]);
  }

  if (!signedIn) return <Redirect href="/friends" />;
  const asked = new Set(overview?.outgoing.map((p) => p.id));
  const already = new Set(overview?.friends.map((p) => p.id));
  const blocked = new Set(overview?.blocked.map((p) => p.id));
  const shown = people.filter((p) => !already.has(p.id) && !blocked.has(p.id));
  return (
    <Screen>
      <T dim>{s.nearbyBody}</T>
      {message && <T accessibilityLiveRegion="polite">{message}</T>}
      {shown.map((p) => (
        <Card key={p.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <Avatar avatar={avatarOf(p)} />
            <T variant="heading" style={{ flex: 1 }}>{p.username}</T>
            {asked.has(p.id) ? (
              <T dim>{s.asked}</T>
            ) : (
              <Button
                kind="primary" label={s.add} disabled={busy}
                onPress={() => void run(async () => s.results[await friends.requestFriend(p.username)])}
              />
            )}
          </View>
          <Button kind="plain" label={s.block} disabled={busy} onPress={() => askToBlock(p)} />
        </Card>
      ))}
      {state === 'failed' || state === 'tooMany' ? (
        <T center>{state === 'failed' ? s.failed : s.nearbyTooMany}</T>
      ) : (
        <View style={{ alignItems: 'center', gap: space.m, padding: space.l }}>
          <ActivityIndicator />
          <T dim center>{state === 'noLocation' ? s.nearbyNoLocation : shown.length === 0 ? s.nearbyNone : ''}</T>
        </View>
      )}
    </Screen>
  );
}
