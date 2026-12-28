import { View } from 'react-native';

import { useData } from '@/features/hooks';
import { setAppearance, settings } from '@/services/app';
import { strings } from '@/strings';
import { Button, space, T } from '@/ui';

const MODES = ['auto', 'light', 'dark'] as const;

/** Light, dark, or whatever the phone is set to. */
export function AppearanceChoice() {
  const current = useData(() => settings.get('appearance'));
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {MODES.map((mode) => (
          <Button
            key={mode}
            label={strings.settings.appearances[mode]}
            selected={mode === current}
            style={{ flexGrow: 1 }}
            onPress={() => setAppearance(mode)}
          />
        ))}
      </View>
      <T dim variant="small">{strings.settings.appearanceBody}</T>
    </>
  );
}
