import { View } from 'react-native';

import { strings } from '@/strings';
import { Button, Icon, Section, space, T, Toggle, useTheme } from '@/ui';

import { Spot } from '../Stage';
import type { PageProps } from './index';

const s = strings.settings;
const nothing = () => {};

/** The switches are as they are at first. */
export function SettingsPage({ friends }: PageProps) {
  const theme = useTheme();
  return (
    <View style={{ flexGrow: 1, padding: space.m, gap: space.m, backgroundColor: theme.background }}>
      <Spot id="arrivals">
        <Section title={s.notifications}>
          <Toggle label={s.arrivals} body={s.arrivalsBody} value={false} onChange={nothing} />
        </Section>
      </Spot>
      <Spot id="memories">
        <Section title={s.memories}>
          <Row label={strings.map.filter} value={strings.map.filters.all} />
          <Toggle label={s.saveCaptures} value onChange={nothing} />
          <Toggle label={s.preferGallery} body={s.preferGalleryBody} value={false} onChange={nothing} />
          <Row label={s.correct} />
        </Section>
      </Spot>
      {friends && (
        <Spot id="backup">
          <Section title={s.backup}>
            <Toggle label={s.backUp} body={s.backUpBody} value={false} onChange={nothing} />
          </Section>
        </Spot>
      )}
      <Section title={s.ignored}>
        <T dim variant="small">{s.ignoredEmpty}</T>
        <Button icon="here" label={s.addHere} onPress={nothing} />
      </Section>
    </View>
  );
}

function Row({ label, value }: { label: string; value?: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s, minHeight: 44 }}>
      <T style={{ flexGrow: 1 }}>{label}</T>
      {value && <T dim>{value}</T>}
      <Icon name="right" size={16} color={theme.secondary} />
    </View>
  );
}
