import { useState } from 'react';

import { strings } from '@/strings';
import { Button, Input, T } from '@/ui';

/** Goes inside a sheet. The caller decides when the new name takes effect. */
export function RenamePlace({
  name: initial, body, save = strings.common.save, onSave, onCancel,
}: {
  name: string | null;
  /** Who else the name changes for. */
  body?: string;
  save?: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial ?? '');
  return (
    <>
      <T variant="heading">{strings.place.rename}</T>
      <Input
        autoFocus
        value={name}
        onChangeText={setName}
        maxLength={80}
        accessibilityLabel={strings.place.renameLabel}
      />
      {body && <T dim variant="small">{body}</T>}
      <Button kind="primary" label={save} disabled={!name.trim()} onPress={() => onSave(name.trim())} />
      <Button kind="plain" label={strings.common.cancel} onPress={onCancel} />
    </>
  );
}
