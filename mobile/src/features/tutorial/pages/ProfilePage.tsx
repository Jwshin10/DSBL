import { View } from 'react-native';

import { strings } from '@/strings';
import { Avatar, Button, Section, space, T, useTheme } from '@/ui';

import { Spot } from '../Stage';
import { yourAvatar } from '../you';

const s = strings.profile;
const { sample } = strings.tutorial;
const nothing = () => {};

export function ProfilePage() {
  const theme = useTheme();
  return (
    <View style={{ flexGrow: 1, padding: space.m, gap: space.m, backgroundColor: theme.background }}>
      <View style={{ gap: space.s, paddingTop: space.s }}>
        <View style={{ alignItems: 'center' }}>
          <Avatar avatar={yourAvatar} size={144} />
        </View>
        {/* Without the avatar, which would make it taller than a small phone has room for. */}
        <Spot id="you" style={{ gap: space.m }}>
          <View style={{ gap: space.s }}>
            <T variant="title" center>{sample.you}</T>
            <T center>{sample.about}</T>
          </View>
          <View style={{ gap: space.s }}>
            <Button icon="person" label={s.changeAvatar} onPress={nothing} />
            <Button icon="pencil" label={s.editAbout} onPress={nothing} />
            <Button label={strings.friends.changeUsername} onPress={nothing} />
          </View>
        </Spot>
      </View>
      <Section title={s.yours}>
        <T>{s.yourMemories(12, 5)}</T>
        <T>{s.friends(2)}</T>
        <T dim variant="small">{s.whoSees}</T>
      </Section>
    </View>
  );
}
