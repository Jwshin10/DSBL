import { View } from 'react-native';

import { avatarOf, type Avatar as Looks } from '@/core/avatar';
import { strings } from '@/strings';
import { Avatar, Button, Card, Icon, Input, Section, space, T, useTheme } from '@/ui';

import { Spot } from '../Stage';
import { yourAvatar } from '../you';

const s = strings.friends;
const { sample } = strings.tutorial;
const nothing = () => {};

export function FriendsPage() {
  const theme = useTheme();
  return (
    <View style={{ flexGrow: 1, padding: space.m, gap: space.m, backgroundColor: theme.background }}>
      <Card>
        <Person name={sample.you} avatar={yourAvatar} dim={s.yourProfile} />
      </Card>
      <Spot id="addFriend">
        <Section title={s.add}>
          {/* Filled in, as the button under it is faded until there is a name. */}
          <Input value={sample.newFriend} editable={false} />
          <Button kind="primary" label={s.ask} onPress={nothing} />
          <Button icon="search" label={s.nearby} onPress={nothing} />
        </Section>
      </Spot>
      <Spot id="people">
        <Section title={s.list}>
          <Person name={sample.friend} />
          <Person name={sample.otherFriend} />
        </Section>
      </Spot>
      <Section title={s.account}>
        <Button label={s.signOut} onPress={nothing} />
        <Button label={s.signOutOthers} onPress={nothing} />
      </Section>
    </View>
  );
}

function Person({ name, avatar = avatarOf({ id: name }), dim }: { name: string; avatar?: Looks; dim?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s + 4, minHeight: 45 }}>
      <Avatar avatar={avatar} />
      <View style={{ flex: 1 }}>
        <T>{name}</T>
        {dim && <T dim variant="small">{dim}</T>}
      </View>
      <Icon name="right" size={20} />
    </View>
  );
}
