import { useState } from 'react';
import { View } from 'react-native';

import { strings } from '@/strings';
import { Button, Card, Input, Sheet, space, T } from '@/ui';
import { formatDate } from '@/ui/format';

/** A place about to be shared. */
export type SharedAs = {
  key: string;
  /** Null if it has none yet; undefined while it is being looked up. */
  name: string | null | undefined;
  /** When it happened, to tell places without a name apart. */
  date?: number;
};

/** The names friends will see on their pins, each with a way to change it. */
export function FriendsSee({
  places, onRename,
}: {
  places: readonly SharedAs[];
  onRename: (keys: string[], name: string) => void;
}) {
  const [editing, setEditing] = useState<string[] | null>(null);
  const [name, setName] = useState('');

  // One row for each name. Places without one can be anywhere, so each has its own.
  const rows: (SharedAs & { keys: string[] })[] = [];
  for (const place of places) {
    const same = place.name ? rows.find((r) => r.name === place.name) : undefined;
    if (same) same.keys.push(place.key);
    else rows.push({ ...place, keys: [place.key] });
  }
  const many = rows.length > 1;

  function text({ name, keys, date }: (typeof rows)[number]) {
    if (name) return many ? strings.share.placesNamed(name, keys.length) : strings.share.seeNamed(name);
    const looking = name === undefined;
    if (!many) return looking ? strings.share.seeLooking : strings.share.seeLater;
    return (looking ? strings.share.looking : strings.share.later)(formatDate(date!));
  }

  return (
    <Card>
      {many && <T>{strings.share.seeMany}</T>}
      {rows.map((row) => (
        <View key={row.key} style={{ gap: space.s }}>
          <T accessibilityLiveRegion="polite">{text(row)}</T>
          <Button
            icon="pencil"
            label={row.name ? strings.share.changeName : strings.share.nameNow}
            hint={text(row)}
            onPress={() => {
              setName(row.name ?? '');
              setEditing(row.keys);
            }}
          />
        </View>
      ))}
      {/* In a sheet of its own, so the keyboard never covers the field. */}
      <Sheet visible={editing !== null} onClose={() => setEditing(null)}>
        <T variant="heading">{strings.share.changeName}</T>
        <Input
          autoFocus
          value={name}
          onChangeText={setName}
          maxLength={80}
          accessibilityLabel={strings.place.renameLabel}
        />
        <T dim variant="small">{strings.share.nameForYouToo}</T>
        <Button
          kind="primary"
          label={strings.share.useName}
          disabled={!name.trim()}
          onPress={() => {
            onRename(editing!, name.trim());
            setEditing(null);
          }}
        />
        <Button kind="plain" label={strings.common.cancel} onPress={() => setEditing(null)} />
      </Sheet>
    </Card>
  );
}
