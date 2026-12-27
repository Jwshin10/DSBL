import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAppActive, useData } from '@/features/hooks';
import { isScanning, photos, scan, settings } from '@/services/app';
import { openPhoneSettings } from '@/services/native/system';
import type { PhotoAccess } from '@/services/ports';
import { strings } from '@/strings';
import { Button, Card, Message, space, T } from '@/ui';

import { MomentList } from './MomentList';
import { useMoments } from './moments';

export function SuggestionsScreen() {
  const router = useRouter();
  const active = useAppActive();
  const moments = useMoments();
  const scanning = useData(isScanning);
  const [access, setAccess] = useState<PhotoAccess | null>(null);
  // Access can change in iPhone Settings while the app is away.
  useEffect(() => {
    if (active) void photos.access().then(setAccess);
  }, [active]);

  async function askForPhotos() {
    const next = await photos.requestAccess();
    setAccess(next);
    if (settings.get('lookBackFrom') === null) router.push('/onboarding?step=photos');
    else scan();
  }

  const busy = scanning && moments.length > 0;
  const header = (access === 'limited' || busy) && (
    <View style={{ gap: space.m }}>
      {access === 'limited' && (
        <Card>
          <T dim>{strings.suggestions.limited}</T>
          <Button label={strings.suggestions.shareMore} onPress={() => void photos.shareMore().then(scan)} />
        </Card>
      )}
      {busy && (
        <View style={styles.scanning}>
          <ActivityIndicator />
          <T dim variant="small">{strings.suggestions.scanning}</T>
        </View>
      )}
    </View>
  );

  function emptyState() {
    if (access === null) return null;
    if (access === 'undetermined') {
      return (
        <Message title={strings.suggestions.askTitle} body={strings.suggestions.askBody}>
          <Button kind="primary" label={strings.onboarding.allowPhotos} onPress={() => void askForPhotos()} />
          <Button label={strings.add.fromPhotos} onPress={() => router.push('/add')} />
        </Message>
      );
    }
    if (access === 'denied') {
      return (
        <Message title={strings.suggestions.deniedTitle} body={strings.suggestions.deniedBody}>
          <Button kind="primary" label={strings.add.fromPhotos} onPress={() => router.push('/add')} />
          <Button label={strings.common.openSettings} onPress={openPhoneSettings} />
        </Message>
      );
    }
    if (scanning) {
      return (
        <Message title={strings.suggestions.scanning}>
          <ActivityIndicator size="large" />
        </Message>
      );
    }
    return (
      <Message title={strings.suggestions.empty} body={strings.suggestions.emptyBody}>
        <Button label={strings.add.fromPhotos} onPress={() => router.push('/add')} />
      </Message>
    );
  }

  const canSuggest = access === 'full' || access === 'limited';
  return (
    <MomentList
      moments={canSuggest ? moments : []}
      header={header}
      empty={emptyState() ?? undefined}
    />
  );
}

const styles = StyleSheet.create({
  scanning: { flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'center' },
});
