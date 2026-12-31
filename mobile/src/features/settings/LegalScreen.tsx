import { Stack, useLocalSearchParams } from 'expo-router';
import { memo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { privacyPolicy, terms, type LegalText } from '@/legal';
import licences from '@/licences.json';
import { operator, writeTo } from '@/services/native/system';
import { strings } from '@/strings';
import { Button, Screen, space, T, useTheme } from '@/ui';

const s = strings.legal;

/** The privacy policy, the terms, or the licences of what Linger is built with. */
export function LegalScreen() {
  const { page } = useLocalSearchParams<{ page?: string }>();
  if (page === 'licences') return <Licences />;
  return <Words text={page === 'terms' ? terms(operator) : privacyPolicy(operator)} />;
}

function Words({ text }: { text: LegalText }) {
  return (
    <Screen>
      <Stack.Screen options={{ title: text.title }} />
      <T dim variant="small">{s.updated(text.updated)}</T>
      {text.sections.map(({ heading, body, points }, i) => (
        <View key={i} style={{ gap: space.s }}>
          {heading && <T variant="heading">{heading}</T>}
          {body && <T>{body}</T>}
          {points?.map((point) => (
            <View key={point} style={{ flexDirection: 'row', gap: space.s }}>
              <T accessible={false} importantForAccessibility="no">•</T>
              <T style={{ flex: 1 }}>{point}</T>
            </View>
          ))}
        </View>
      ))}
      {operator && <Button label={s.contact} onPress={() => writeTo(operator!.email)} />}
    </Screen>
  );
}

/** Long, so only what is on the screen is drawn. */
function Licences() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <>
      <Stack.Screen options={{ title: s.licences }} />
      <FlatList
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={{ padding: space.m, gap: space.m, paddingBottom: insets.bottom + space.l }}
        data={licences}
        keyExtractor={(item) => item.names[0]!}
        ListHeaderComponent={<T dim>{s.licencesBody}</T>}
        renderItem={({ item }) => <Licence names={item.names} text={item.text} />}
      />
    </>
  );
}

const Licence = memo(function Licence({ names, text }: { names: string[]; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.s }}>
      <T>{names.join(', ')}</T>
      {open && <T dim variant="small">{text}</T>}
      <Button kind="plain" label={open ? s.hideLicence : s.showLicence} hint={names[0]} onPress={() => setOpen(!open)} />
    </View>
  );
});
