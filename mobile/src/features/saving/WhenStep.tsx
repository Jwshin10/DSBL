import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { partsToTime, plausibleDate, timeToParts, type DateParts } from '@/core/dates';
import { clock } from '@/services/app';
import { strings } from '@/strings';
import { Button, inputStyle, Screen, space, T, TopBar, useTheme } from '@/ui';

const FIELDS: { key: keyof DateParts; digits: number }[] = [
  { key: 'year', digits: 4 },
  { key: 'month', digits: 2 },
  { key: 'day', digits: 2 },
  { key: 'hour', digits: 2 },
  { key: 'minute', digits: 2 },
];

/** Date and time entry with plain fields, so it needs no extra native package. */
export function WhenStep({
  body, initial, onPick, onClose,
}: {
  body: string;
  initial: number | null;
  onPick: (at: number) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [fields, setFields] = useState<Record<keyof DateParts, string>>(() => {
    const now = clock.now();
    const parts = timeToParts(plausibleDate(initial, now) ? initial : now);
    return {
      year: String(parts.year),
      month: String(parts.month),
      day: String(parts.day),
      hour: String(parts.hour).padStart(2, '0'),
      minute: String(parts.minute).padStart(2, '0'),
    };
  });
  const value = Object.values(fields).every((f) => /^\d+$/.test(f))
    ? partsToTime({
        year: Number(fields.year),
        month: Number(fields.month),
        day: Number(fields.day),
        hour: Number(fields.hour),
        minute: Number(fields.minute),
      })
    : null;
  const valid = plausibleDate(value, clock.now());

  const field = ({ key, digits }: (typeof FIELDS)[number]) => (
    <View key={key} style={{ flexGrow: 1, minWidth: 84, gap: space.xs }}>
      <T variant="small" dim>{strings.when[key as 'year']}</T>
      <TextInput
        style={inputStyle(theme)}
        value={fields[key]}
        onChangeText={(text) =>
          setFields((f) => ({ ...f, [key]: text.replace(/\D/g, '').slice(0, digits) }))
        }
        keyboardType="number-pad"
        maxLength={digits}
        selectTextOnFocus
        accessibilityLabel={strings.when[key as 'year']}
      />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <TopBar title={strings.when.title} onClose={onClose} />
      <Screen
        footer={
          <Button
            kind="primary"
            label={strings.common.done}
            disabled={!valid}
            onPress={() => valid && onPick(value)}
          />
        }
      >
        <T dim>{body}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {FIELDS.slice(0, 3).map(field)}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {FIELDS.slice(3).map(field)}
        </View>
        {!valid && <T color={theme.danger}>{strings.when.invalid}</T>}
      </Screen>
    </View>
  );
}
