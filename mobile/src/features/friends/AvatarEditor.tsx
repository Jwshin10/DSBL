import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { avatarCode, avatarParts, choicesOf, randomAvatar, type Avatar as Looks, type AvatarPart } from '@/core/avatar';
import { useFriends } from '@/features/hooks';
import { friends } from '@/services/app';
import { strings } from '@/strings';
import { Avatar, Button, Icon, PixelBox, PixelFrame, Screen, space, T, useTheme } from '@/ui';

import { looksOf } from './looks';
import { useTask } from './useTask';

const s = strings.avatar;

/** Changing it later, from the user's profile. */
export function AvatarScreen() {
  const router = useRouter();
  const looks = looksOf(useFriends(), null);
  if (!looks) return <Redirect href="/friends" />;
  return <AvatarEditor start={looks} onDone={() => router.back()} />;
}

/** Everyone starts with an avatar made for them, and can keep it, shuffle it or change each part. */
export function AvatarEditor({ start, onDone, onLater }: {
  start: Looks;
  onDone?: () => void;
  /** For the first time, when it isn't what the user came for. */
  onLater?: () => void;
}) {
  const theme = useTheme();
  const [looks, setLooks] = useState(start);
  const [part, setPart] = useState<AvatarPart>('hair');
  const { busy, message, run } = useTask();
  return (
    <Screen
      footer={
        <>
          {message && <T dim center accessibilityLiveRegion="polite">{message}</T>}
          <Button
            kind="primary" label={strings.common.save} busy={busy}
            onPress={() => void run(async () => {
              await friends.setAvatar(avatarCode(looks));
              onDone?.();
            })}
          />
          {onLater && <Button kind="plain" label={s.later} disabled={busy} onPress={onLater} />}
        </>
      }
    >
      {onLater && (
        <>
          <T variant="title" center>{s.firstTitle}</T>
          <T dim center>{s.firstBody}</T>
        </>
      )}
      <View style={styles.preview}>
        <Avatar avatar={looks} size={126} />
        <Button icon="sparkles" label={s.shuffle} onPress={() => setLooks(randomAvatar(Math.random))} />
      </View>
      <View style={styles.wrap}>
        {avatarParts.map((p) => (
          <Button key={p} label={s.parts[p]} selected={p === part} style={styles.part} onPress={() => setPart(p)} />
        ))}
      </View>
      <View style={[styles.wrap, { justifyContent: 'center' }]}>
        {Array.from({ length: choicesOf(part) }, (_, i) => {
          const on = looks[part] === i;
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={s.choice(s.parts[part], i + 1, choicesOf(part))}
              accessibilityState={{ selected: on }}
              onPress={() => setLooks({ ...looks, [part]: i })}
              style={styles.choice}
            >
              {on && <PixelFrame fill={theme.sea} line={theme.line} />}
              <Avatar avatar={{ ...looks, [part]: i }} size={54} />
              {on && (
                <PixelBox fill={theme.sea} line={theme.line} style={styles.tick}>
                  <Icon name="check" size={16} color={theme.onSea} />
                </PixelBox>
              )}
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', gap: space.m },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  // Three in a row, or fewer with large text.
  part: { flexGrow: 1, flexBasis: '30%', paddingHorizontal: space.s },
  choice: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  tick: { position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
});
