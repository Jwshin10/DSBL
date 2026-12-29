import { useState } from 'react';
import { View } from 'react-native';

import { strings } from '@/strings';
import { Button, Card, Sheet, space, T } from '@/ui';
import { formatDate } from '@/ui/format';

import { RenamePlace } from './RenamePlace';

/** A place memories are about to be saved to, or shared from. */
export type NamedPlace = {
  key: string;
  /** Null if it has none yet; undefined while it is being looked up. */
  name: string | null | undefined;
  /** When it happened, to tell places without a name apart. */
  date?: number;
};

type Row = NamedPlace & { keys: string[] };

/** The names of places, each with a way to change it. */
export function PlaceNames({
  places, shared, onRename,
}: {
  places: readonly NamedPlace[];
  /** Friends will see them on their pins. */
  shared: boolean;
  onRename: (keys: string[], name: string) => void;
}) {
  // Kept while the sheet slides away, so it doesn't go empty first.
  const [editing, setEditing] = useState<Row | null>(null);
  const [open, setOpen] = useState(false);

  // One row for each name. Places without one can be anywhere, so each has its own.
  const rows: Row[] = [];
  for (const place of places) {
    const same = place.name ? rows.find((r) => r.name === place.name) : undefined;
    if (same) same.keys.push(place.key);
    else rows.push({ ...place, keys: [place.key] });
  }
  if (rows.length === 0) return null;
  const many = rows.length > 1;

  function text({ name, keys, date }: Row) {
    const one = shared ? strings.share : strings.place;
    if (name) return many ? strings.share.placesNamed(name, keys.length) : one.seeNamed(name);
    const looking = name === undefined;
    if (!many) return looking ? one.seeLooking : one.seeLater;
    return (looking ? strings.share.looking : strings.share.later)(formatDate(date!));
  }

  return (
    <Card>
      {many && <T>{shared ? strings.share.seeMany : strings.place.seeMany}</T>}
      {rows.map((row) => (
        <View key={row.key} style={{ gap: space.s }}>
          <T accessibilityLiveRegion="polite">{text(row)}</T>
          <Button
            icon="pencil"
            label={row.name ? strings.share.changeName : strings.share.nameNow}
            hint={text(row)}
            onPress={() => {
              setEditing(row);
              setOpen(true);
            }}
          />
        </View>
      ))}
      {/* In a sheet of its own, so the keyboard never covers the field. */}
      <Sheet visible={open} onClose={() => setOpen(false)}>
        {editing && (
          <RenamePlace
            name={editing.name ?? null}
            body={shared ? strings.share.nameForYouToo : strings.place.renameBody}
            save={strings.share.useName}
            onSave={(name) => {
              onRename(editing.keys, name);
              setOpen(false);
            }}
            onCancel={() => setOpen(false)}
          />
        )}
      </Sheet>
    </Card>
  );
}
