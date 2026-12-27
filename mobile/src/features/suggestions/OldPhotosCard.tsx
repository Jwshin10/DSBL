import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { daysTaken } from '@/core/oldPhotos';
import { useAreaName } from '@/features/hooks';
import { strings } from '@/strings';
import { Button, Card, T } from '@/ui';
import { formatMonths } from '@/ui/format';

import { ignoreAround, putOff } from './moments';
import { keepAnyway, type OldPhotosHere } from './oldPhotos';

const s = strings.oldPhotos;

export function useOpenOldPhotos() {
  const router = useRouter();
  return ({ at }: OldPhotosHere) =>
    router.push({ pathname: '/here', params: { latitude: at.latitude, longitude: at.longitude } });
}

/** On the map, when the user is back where they took photos before Linger. */
export function OldPhotosCard({ here }: { here: OldPhotosHere }) {
  const open = useOpenOldPhotos();
  const name = useAreaName(here.at);
  const { assets } = here;
  if (here.everyday) {
    return (
      <Card>
        <View style={{ gap: 2 }}>
          <T variant="heading">{s.everydayTitle}</T>
          <T dim>{s.everydayBody(daysTaken(assets))}</T>
        </View>
        <Button icon="eye.slash" label={s.everydayYes} onPress={() => ignoreAround(here.at, name)} />
        <Button kind="plain" label={s.everydayNo} onPress={() => keepAnyway(here.at)} />
      </Card>
    );
  }
  const times = assets.map((a) => a.capturedAt!);
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <T variant="heading">{s.title}</T>
        <T dim>
          {s.body(assets.length, formatMonths(times.reduce((a, b) => Math.min(a, b)), times.reduce((a, b) => Math.max(a, b))))}
        </T>
      </View>
      <Button kind="primary" icon="photo.on.rectangle.angled" label={s.look} onPress={() => open(here)} />
      <Button kind="plain" label={strings.suggestions.notNow} onPress={() => putOff(assets)} />
    </Card>
  );
}
