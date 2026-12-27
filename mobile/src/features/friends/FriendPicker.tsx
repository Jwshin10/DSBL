import { View } from 'react-native';

import type { Person } from '@/core/friends';
import { Button, space } from '@/ui';

export function FriendPicker({
  people, chosen, onChange,
}: {
  people: readonly Person[];
  chosen: readonly string[];
  onChange: (chosen: string[]) => void;
}) {
  return (
    <View style={{ gap: space.s }}>
      {people.map(({ id, username }) => {
        const on = chosen.includes(id);
        return (
          <Button
            key={id}
            icon={on ? 'checkmark.circle.fill' : 'circle'}
            label={username}
            selected={on}
            style={{ justifyContent: 'flex-start' }}
            onPress={() => onChange(on ? chosen.filter((c) => c !== id) : [...chosen, id])}
          />
        );
      })}
    </View>
  );
}
