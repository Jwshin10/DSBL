import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, TextInput, View } from 'react-native';

import { tidyUsername, validUsername, type Person } from '@/core/friends';
import { useAppActive, useFriends } from '@/features/hooks';
import { friends } from '@/services/app';
import { strings } from '@/strings';
import { Button, Card, inputStyle, Message, RoundButton, Screen, Sheet, space, T, useTheme } from '@/ui';

import { askToTurnOn } from './backup';
import { ChooseUsername, SignIn } from './SignIn';
import { useTask } from './useTask';

const s = strings.friends;
const REFRESH_EVERY = 15_000;

export function FriendsScreen() {
  const { configured, accountID, overview } = useFriends();
  const [failed, setFailed] = useState(false);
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
  return <Everyone username={overview.username} offline={failed} />;
}

function Everyone({ username, offline }: { username: string; offline: boolean }) {
  const theme = useTheme();
  const router = useRouter();
  const { overview, waiting, tooLarge, backup } = useFriends();
  const [name, setName] = useState('');
  const [options, setOptions] = useState<Person | null>(null);
  const [renaming, setRenaming] = useState(false);
  const adding = useTask();
  const other = useTask();
  if (!overview) return null;
  if (renaming) return <ChooseUsername current={username} onDone={() => setRenaming(false)} />;

  const wanted = tidyUsername(name);
  const add = () =>
    adding.run(async () => {
      const result = await friends.requestFriend(wanted);
      if (result === 'sent' || result === 'accepted') setName('');
      return s.results[result];
    });

  function confirm(title: string, body: string, yes: string, work: () => Promise<void>) {
    Alert.alert(title, body, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: yes, style: 'destructive', onPress: () => void other.run(work) },
    ]);
  }

  return (
    <Screen>
      {offline && <T dim>{s.failed}</T>}
      {other.message && <T dim accessibilityLiveRegion="polite">{other.message}</T>}

      {/* Offered on a new phone, where nothing says the backup exists. */}
      {!backup.on && backup.removing === 0 && overview.backup > 0 && (
        <Section title={strings.settings.inBackup(overview.backup)}>
          <T dim>{strings.settings.inBackupBody}</T>
          <Button kind="primary" label={strings.settings.restore} onPress={askToTurnOn} />
        </Section>
      )}
      {backup.on && backup.restoring !== 0 && <T dim>{strings.settings.restoring(backup.restoring)}</T>}

      <Section title={s.add}>
        <TextInput
          style={inputStyle(theme)}
          value={name}
          onChangeText={setName}
          placeholder={s.addPlaceholder}
          placeholderTextColor={theme.secondary}
          accessibilityLabel={s.addPlaceholder}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="send"
          onSubmitEditing={() => validUsername(wanted) && void add()}
        />
        {adding.message && <T dim accessibilityLiveRegion="polite">{adding.message}</T>}
        <Button kind="primary" label={s.ask} busy={adding.busy} disabled={!validUsername(wanted)} onPress={() => void add()} />
        <Button icon="location.magnifyingglass" label={s.nearby} onPress={() => router.push('/nearby')} />
      </Section>

      {overview.incoming.length > 0 && (
        <Section title={s.requests}>
          {overview.incoming.map((p) => (
            <View key={p.id} style={{ gap: space.s }}>
              <T variant="heading">{p.username}</T>
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <Button style={{ flex: 1 }} kind="primary" label={s.accept} disabled={other.busy} onPress={() => void other.run(() => friends.answerFriend(p.id, true))} />
                <Button style={{ flex: 1 }} label={s.decline} disabled={other.busy} onPress={() => void other.run(() => friends.answerFriend(p.id, false))} />
              </View>
            </View>
          ))}
        </Section>
      )}

      <Section title={s.list}>
        {overview.friends.length === 0 && <T dim>{s.none}</T>}
        {overview.friends.map((p) => (
          <Row key={p.id} name={p.username}>
            <RoundButton icon="ellipsis" size={40} background={theme.raised} label={s.options(p.username)} onPress={() => setOptions(p)} />
          </Row>
        ))}
        {waiting > 0 && <T dim variant="small">{s.waiting(waiting)}</T>}
        {tooLarge > 0 && <T dim variant="small">{s.tooLarge(tooLarge)}</T>}
      </Section>

      {overview.outgoing.length > 0 && (
        <Section title={s.asked}>
          {overview.outgoing.map((p) => (
            <Row key={p.id} name={p.username}>
              <Button kind="plain" label={s.withdraw} disabled={other.busy} onPress={() => void other.run(() => friends.answerFriend(p.id, false))} />
            </Row>
          ))}
        </Section>
      )}

      {overview.blocked.length > 0 && (
        <Section title={s.blocked}>
          {overview.blocked.map((p) => (
            <Row key={p.id} name={p.username}>
              <Button kind="plain" label={s.unblock} disabled={other.busy} onPress={() => void other.run(() => friends.unblock(p.id))} />
            </Row>
          ))}
        </Section>
      )}

      <Section title={s.account}>
        <T>{s.signedInAs(username)}</T>
        <Button label={s.changeUsername} onPress={() => setRenaming(true)} />
        <Button label={s.signOut} onPress={() => confirm(s.signOut, s.signOutBody, s.signOut, friends.signOut)} />
        <Button
          kind="danger" label={s.deleteAccount} busy={other.busy}
          onPress={() => confirm(s.deleteAccount, s.deleteAccountBody, s.deleteAccount, friends.deleteAccount)}
        />
      </Section>

      <Sheet visible={options !== null} onClose={() => setOptions(null)}>
        <T variant="heading">{options?.username}</T>
        <Button
          kind="danger" label={s.remove}
          onPress={() => {
            const p = options!;
            confirm(s.removeTitle(p.username), s.removeBody, s.remove, () => {
              setOptions(null);
              return friends.removeFriend(p.id);
            });
          }}
        />
        <Button
          kind="danger" label={s.block}
          onPress={() => {
            const p = options!;
            confirm(s.blockTitle(p.username), s.blockBody, s.block, () => {
              setOptions(null);
              return friends.block(p.id);
            });
          }}
        />
      </Sheet>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <T variant="heading">{title}</T>
      <Card>{children}</Card>
    </View>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <T style={{ flex: 1 }}>{name}</T>
      {children}
    </View>
  );
}
