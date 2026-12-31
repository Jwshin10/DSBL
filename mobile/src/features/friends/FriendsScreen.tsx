import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';

import { avatarOf } from '@/core/avatar';
import { tidyUsername, validUsername, type Person } from '@/core/friends';
import { useAppActive, useFriends } from '@/features/hooks';
import { friends } from '@/services/app';
import { strings } from '@/strings';
import { Avatar, Button, Card, Icon, Input, Message, Screen, Section, space, T } from '@/ui';

import { AvatarEditor } from './AvatarEditor';
import { askToTurnOn } from './backup';
import { ChooseUsername, SignedInAs, SignIn } from './SignIn';
import { useTask } from './useTask';

const s = strings.friends;
const REFRESH_EVERY = 15_000;

export function FriendsScreen() {
  const { configured, accountID, overview } = useFriends();
  const [failed, setFailed] = useState(false);
  const [later, setLater] = useState(false);
  const active = useAppActive();

  // Requests can arrive while this is open.
  useEffect(() => {
    if (!accountID || !active) return;
    const read = () => void friends.refreshOverview().then(() => setFailed(false), () => setFailed(true));
    read();
    const timer = setInterval(read, REFRESH_EVERY);
    return () => clearInterval(timer);
  }, [accountID, active]);

  if (!configured) {
    return (
      <Screen center>
        <Message title={s.unavailableTitle} body={s.unavailableBody} />
      </Screen>
    );
  }
  if (!accountID) return <SignIn />;
  if (!overview) {
    return (
      <Screen center>
        {failed ? <T center>{s.failed}</T> : <ActivityIndicator size="large" />}
        <Button kind="plain" label={s.signOut} onPress={() => void friends.signOut()} />
      </Screen>
    );
  }
  if (!overview.username) return <ChooseUsername />;
  const me = { id: accountID, username: overview.username, avatar: overview.avatar };
  // Null until they have chosen one, which people from before avatars haven't either.
  if (overview.avatar === null && !later) {
    return <AvatarEditor start={avatarOf(me)} onLater={() => setLater(true)} />;
  }
  return <Everyone me={me} offline={failed} />;
}

function Everyone({ me, offline }: { me: Person; offline: boolean }) {
  const router = useRouter();
  const { overview, waiting, tooLarge, unsupported, noRoom, backup } = useFriends();
  const other = useTask();
  /** Apart, so its answer shows beside its button, far below the others'. */
  const phones = useTask();
  if (!overview) return null;

  function confirm(title: string, body: string, yes: string, work: () => Promise<string | void>, task = other) {
    Alert.alert(title, body, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: yes, style: 'destructive', onPress: () => void task.run(work) },
    ]);
  }

  return (
    <Screen>
      {offline && <T dim>{s.failed}</T>}
      {other.message && <T dim accessibilityLiveRegion="polite">{other.message}</T>}

      <Card>
        <ProfileRow person={me} label={s.yourProfile} dim={s.yourProfile} onPress={() => router.push('/profile')} />
      </Card>

      {/* Offered on a new phone, where nothing says the backup exists. */}
      {!backup.on && backup.removing === 0 && overview.backup > 0 && (
        <Section title={strings.settings.inBackup(overview.backup)}>
          <T dim>{strings.settings.inBackupBody}</T>
          <Button kind="primary" label={strings.settings.restore} onPress={askToTurnOn} />
        </Section>
      )}
      {backup.on && backup.restoring !== 0 && <T dim>{strings.settings.restoring(backup.restoring)}</T>}

      <AddFriend />

      {overview.incoming.length > 0 && (
        <Section title={s.requests}>
          {overview.incoming.map((p) => (
            <View key={p.id} style={{ gap: space.s }}>
              <Row person={p} />
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <Button style={{ flex: 1 }} kind="primary" label={s.accept} disabled={other.busy} onPress={() => void other.run(() => friends.answerFriend(p.id, true))} />
                <Button style={{ flex: 1 }} label={s.decline} disabled={other.busy} onPress={() => void other.run(() => friends.answerFriend(p.id, false))} />
              </View>
              <Button
                kind="plain" label={s.block} disabled={other.busy}
                onPress={() => confirm(s.blockTitle(p.username), s.blockStrangerBody, s.block, () => friends.block(p.id))}
              />
            </View>
          ))}
        </Section>
      )}

      <Section title={s.list}>
        {overview.friends.length === 0 && <T dim>{s.none}</T>}
        {overview.friends.map((p) => (
          <ProfileRow
            key={p.id} person={p} label={s.openProfile(p.username)}
            onPress={() => router.push({ pathname: '/profile', params: { id: p.id } })}
          />
        ))}
        {waiting > 0 && <T dim variant="small">{s.waiting(waiting)}</T>}
        {tooLarge > 0 && <T dim variant="small">{s.tooLarge(tooLarge)}</T>}
        {unsupported > 0 && <T dim variant="small">{s.unsupported(unsupported)}</T>}
        {noRoom > 0 && <T dim variant="small">{s.noRoom(noRoom)}</T>}
      </Section>

      {overview.outgoing.length > 0 && (
        <Section title={s.asked}>
          {overview.outgoing.map((p) => (
            <Row key={p.id} person={p}>
              <Button kind="plain" label={s.withdraw} disabled={other.busy} onPress={() => void other.run(() => friends.answerFriend(p.id, false))} />
            </Row>
          ))}
        </Section>
      )}

      {overview.blocked.length > 0 && (
        <Section title={s.blocked}>
          {overview.blocked.map((p) => (
            <Row key={p.id} person={p} plain>
              <Button kind="plain" label={s.unblock} disabled={other.busy} onPress={() => void other.run(() => friends.unblock(p.id))} />
            </Row>
          ))}
        </Section>
      )}

      <Section title={s.account}>
        <SignedInAs />
        <Button label={s.signOut} onPress={() => confirm(s.signOut, s.signOutBody, s.signOut, friends.signOut)} />
        <Button
          label={s.signOutOthers} busy={phones.busy}
          onPress={() => confirm(s.signOutOthers, s.signOutOthersBody, s.signOut, async () => {
            await friends.signOutOthers();
            return strings.common.done;
          }, phones)}
        />
        {phones.message && <T dim accessibilityLiveRegion="polite">{phones.message}</T>}
        <Button
          kind="danger" label={s.deleteAccount} busy={other.busy}
          onPress={() => confirm(s.deleteAccount, s.deleteAccountBody, s.deleteAccount, friends.deleteAccount)}
        />
      </Section>
    </Screen>
  );
}

/** Holds the name being typed, so a keystroke doesn't redraw everyone in the list. */
function AddFriend() {
  const router = useRouter();
  const [name, setName] = useState('');
  const adding = useTask();
  const wanted = tidyUsername(name);
  const add = () =>
    adding.run(async () => {
      const result = await friends.requestFriend(wanted);
      if (result === 'sent' || result === 'accepted') setName('');
      return s.results[result];
    });
  return (
    <Section title={s.add}>
      <Input
        value={name}
        onChangeText={setName}
        placeholder={s.addPlaceholder}
        accessibilityLabel={s.addPlaceholder}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="send"
        onSubmitEditing={() => validUsername(wanted) && void add()}
      />
      {adding.message && <T dim accessibilityLiveRegion="polite">{adding.message}</T>}
      <Button kind="primary" label={s.ask} busy={adding.busy} disabled={!validUsername(wanted)} onPress={() => void add()} />
      <Button icon="search" label={s.nearby} onPress={() => router.push('/nearby')} />
    </Section>
  );
}

function Row({ person, plain, dim, children }: {
  person: Person;
  /** Without an avatar: the server doesn't say what blocked people look like. */
  plain?: boolean;
  /** A line under the name. */
  dim?: string;
  children?: ReactNode;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s + 4, minHeight: 45 }}>
      {!plain && <Avatar avatar={avatarOf(person)} />}
      <View style={{ flex: 1 }}>
        <T>{person.username}</T>
        {dim && <T dim variant="small">{dim}</T>}
      </View>
      {children}
    </View>
  );
}

function ProfileRow({ person, label, dim, onPress }: { person: Person; label: string; dim?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Row person={person} dim={dim}>
        <Icon name="right" size={20} />
      </Row>
    </Pressable>
  );
}
