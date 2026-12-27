import { useState } from 'react';
import { TextInput } from 'react-native';

import { tidyUsername, validUsername } from '@/core/friends';
import { friends } from '@/services/app';
import { strings } from '@/strings';
import { Button, inputStyle, Screen, T, useTheme } from '@/ui';

import { useTask } from './useTask';

const s = strings.friends;

/** Signing in with a code sent by email. A new address makes a new account. */
export function SignIn() {
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const { busy, message, run } = useTask();
  const address = email.trim();

  const send = () =>
    run(async () => {
      const result = await friends.sendCode(address);
      if (result === 'tooMany') return s.tooManyCodes;
      if (result === 'invalid') return s.badEmail;
      setCode('');
      setSentTo(address);
    });

  if (sentTo === null) {
    return (
      <Screen>
        <T variant="title">{s.signInTitle}</T>
        <T dim>{s.signInBody}</T>
        <TextInput
          style={inputStyle(theme)}
          value={email}
          onChangeText={setEmail}
          placeholder={s.email}
          placeholderTextColor={theme.secondary}
          accessibilityLabel={s.email}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
        />
        {message && <T dim accessibilityLiveRegion="polite">{message}</T>}
        <Button kind="primary" label={s.sendCode} busy={busy} disabled={!/^\S+@\S+\.\S+$/.test(address)} onPress={() => void send()} />
      </Screen>
    );
  }
  return (
    <Screen>
      <T>{s.codeSent(sentTo)}</T>
      <TextInput
        autoFocus
        style={[inputStyle(theme), { fontSize: 24, letterSpacing: 4 }]}
        value={code}
        onChangeText={(text) => setCode(text.replace(/\D/g, ''))}
        maxLength={10}
        placeholder={s.code}
        placeholderTextColor={theme.secondary}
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
      <Button kind="plain" label={s.otherEmail} onPress={() => setSentTo(null)} />
    </Screen>
  );
}

export function ChooseUsername({ current = '', onDone }: { current?: string; onDone?: () => void }) {
  const theme = useTheme();
  const [name, setName] = useState(current);
  const { busy, message, run } = useTask();
  const wanted = tidyUsername(name);
  return (
    <Screen>
      <T variant="title">{s.usernameTitle}</T>
      <T dim>{s.usernameBody}</T>
      <TextInput
        style={inputStyle(theme)}
        value={name}
        onChangeText={setName}
        maxLength={21}
        placeholder={s.username}
        placeholderTextColor={theme.secondary}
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
      {onDone && <Button kind="plain" label={strings.common.cancel} onPress={onDone} />}
    </Screen>
  );
}
