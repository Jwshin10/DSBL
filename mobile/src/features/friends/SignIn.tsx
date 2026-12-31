import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { tidyUsername, validUsername } from '@/core/friends';
import { MIN_AGE } from '@/legal';
import { friends } from '@/services/app';
import { strings } from '@/strings';
import { Button, Input, Screen, T, Toggle } from '@/ui';

import { useTask } from './useTask';

const s = strings.friends;

/** Has to be switched on by hand before an account can be made or used, never beforehand. */
function Agree({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  const router = useRouter();
  return (
    <>
      <Toggle label={strings.legal.agree(MIN_AGE)} value={value} onChange={onChange} />
      <Button kind="plain" label={strings.legal.terms} onPress={() => router.push('/legal?page=terms')} />
      <Button kind="plain" label={strings.legal.privacy} onPress={() => router.push('/legal?page=privacy')} />
    </>
  );
}

/** Signing in with a code sent by email. A new address makes a new account. */
export function SignIn() {
  // Leaving to read the email, even if iOS closes the app, comes back to typing the code.
  const [sentTo, setSentTo] = useState(() => friends.codeSentTo());
  const [email, setEmail] = useState(sentTo ?? '');
  const [code, setCode] = useState('');
  /** Null unless signing in with one. */
  const [password, setPassword] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const { busy, message, run } = useTask();
  const address = email.trim();
  const validAddress = /^\S+@\S+\.\S+$/.test(address);

  const send = () =>
    run(async () => {
      const result = await friends.sendCode(address);
      if (result === 'tooMany') return s.tooManyCodes;
      if (result === 'invalid') return s.badEmail;
      setCode('');
      setSentTo(address);
    });
  const typeCode = () =>
    run(async () => {
      friends.awaitCode(address);
      setCode('');
      setSentTo(address);
    });
  const useOtherEmail = () => {
    friends.awaitCode(null);
    setSentTo(null);
  };

  /** `content` tells iOS what to fill in: the name that goes with a password, or just an address. */
  const emailInput = (content: 'username' | 'emailAddress') => (
    <Input
      value={email}
      onChangeText={setEmail}
      placeholder={s.email}
      accessibilityLabel={s.email}
      keyboardType="email-address"
      textContentType={content}
      autoComplete="email"
      autoCapitalize="none"
      autoCorrect={false}
    />
  );

  if (password !== null) {
    return (
      <Screen>
        <T variant="title">{s.usePassword}</T>
        <T dim>{s.passwordBody}</T>
        {emailInput('username')}
        <Input
          value={password}
          onChangeText={setPassword}
          placeholder={s.password}
          accessibilityLabel={s.password}
          secureTextEntry
          textContentType="password"
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Agree value={agreed} onChange={setAgreed} />
        {message && <T dim accessibilityLiveRegion="polite">{message}</T>}
        <Button
          kind="primary"
          label={s.signIn}
          busy={busy}
          disabled={!validAddress || !password || !agreed}
          onPress={() => void run(async () => ((await friends.signInWithPassword(address, password)) ? null : s.wrongPassword))}
        />
        <Button kind="plain" label={s.useCode} disabled={busy} onPress={() => setPassword(null)} />
      </Screen>
    );
  }
  if (sentTo === null) {
    return (
      <Screen>
        <T variant="title">{s.signInTitle}</T>
        <T dim>{s.signInBody}</T>
        {emailInput('emailAddress')}
        <Agree value={agreed} onChange={setAgreed} />
        {message && <T dim accessibilityLiveRegion="polite">{message}</T>}
        <Button kind="primary" label={s.sendCode} busy={busy} disabled={!validAddress || !agreed} onPress={() => void send()} />
        {message === s.tooManyCodes && (
          <Button kind="plain" label={s.haveCode} disabled={busy || !validAddress || !agreed} onPress={() => void typeCode()} />
        )}
        <Button kind="plain" label={s.usePassword} disabled={busy} onPress={() => setPassword('')} />
      </Screen>
    );
  }
  return (
    <Screen>
      <T>{s.codeSent(sentTo)}</T>
      <Input
        autoFocus
        style={{ fontSize: 24, letterSpacing: 4 }}
        value={code}
        onChangeText={(text) => setCode(text.replace(/\D/g, ''))}
        maxLength={10}
        placeholder={s.code}
        accessibilityLabel={s.code}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
      />
      {message && <T dim accessibilityLiveRegion="polite">{message}</T>}
      <Button
        kind="primary"
        label={s.signIn}
        busy={busy}
        disabled={code.length < 6}
        onPress={() => void run(async () => ((await friends.verifyCode(sentTo, code)) ? null : s.wrongCode))}
      />
      <Button kind="plain" label={s.otherEmail} onPress={useOtherEmail} />
    </Screen>
  );
}

/** Which account this is: a mistyped address makes a new, empty one. */
export function SignedInAs() {
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    void friends.email().then(setEmail, () => undefined);
  }, []);
  return email ? <T dim>{s.signedInAs(email)}</T> : null;
}

export function ChooseUsername({ current = '', onDone }: { current?: string; onDone?: () => void }) {
  const [name, setName] = useState(current);
  const { busy, message, run } = useTask();
  const wanted = tidyUsername(name);
  const confirmDelete = () =>
    Alert.alert(s.deleteAccount, s.deleteAccountBody, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: s.deleteAccount, style: 'destructive', onPress: () => void run(() => friends.deleteAccount()) },
    ]);
  return (
    <Screen>
      <T variant="title">{s.usernameTitle}</T>
      <T dim>{s.usernameBody}</T>
      <Input
        value={name}
        onChangeText={setName}
        maxLength={21}
        placeholder={s.username}
        accessibilityLabel={s.username}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {message && <T dim accessibilityLiveRegion="polite">{message}</T>}
      <Button
        kind="primary"
        label={strings.common.save}
        busy={busy}
        disabled={!validUsername(wanted)}
        onPress={() =>
          void run(async () => {
            const result = await friends.setUsername(wanted);
            if (result !== 'ok') return s[result];
            onDone?.();
          })
        }
      />
      {onDone ? (
        <Button kind="plain" label={strings.common.cancel} onPress={onDone} />
      ) : (
        // The account is there already, with an email address, so it can also be left or deleted here.
        <>
          <SignedInAs />
          <Button kind="plain" label={s.signOut} disabled={busy} onPress={() => void run(() => friends.signOut())} />
          <Button kind="danger" label={s.deleteAccount} disabled={busy} onPress={confirmDelete} />
        </>
      )}
    </Screen>
  );
}
