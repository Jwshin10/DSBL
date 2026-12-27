import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { defaultLookBack, lookBackStart, type LookBack } from '@/core/scan';
import { clock, friends, photos, scan, settings } from '@/services/app';
import { strings } from '@/strings';
import { Button, Icon, Screen, space, T, useTheme } from '@/ui';

import { LookBackChoice } from './LookBackChoice';

const ICONS = ['mappin.and.ellipse', 'lock.fill', 'iphone'] as const;
const { pages } = strings.onboarding;

/** Three pages, then Photos access and how far back to look. */
export function OnboardingScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  // Opened again from Suggestions if Photos was put off the first time.
  const { step: startAt } = useLocalSearchParams<{ step?: string }>();
  const [step, setStep] = useState(startAt === 'photos' ? pages.length + 1 : 0);
  const [lookBack, setLookBack] = useState<LookBack>(defaultLookBack);
  const [busy, setBusy] = useState(false);

  const [askFriends, setAskFriends] = useState(false);

  /** Friends come last, and only the first time. */
  function finish() {
    const { configured, accountID } = friends.getSnapshot();
    if (configured && !accountID && startAt !== 'photos') setAskFriends(true);
    else leave();
  }

  function leave() {
    settings.set('onboarded', true);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function allowPhotos() {
    setBusy(true);
    const access = await photos.requestAccess().finally(() => setBusy(false));
    if (access === 'full' || access === 'limited') setStep(pages.length + 1);
    else finish();
  }

  const top = <View style={{ height: insets.top + space.l }} />;

  if (askFriends) {
    return (
      <Screen
        center
        footer={
          <>
            <Button
              kind="primary"
              icon="person.2.fill"
              label={strings.friends.onboardingYes}
              onPress={() => {
                leave();
                router.push('/friends');
              }}
            />
            <Button kind="plain" label={strings.friends.onboardingNo} onPress={leave} />
          </>
        }
      >
        {top}
        <T variant="title" center>{strings.friends.onboardingTitle}</T>
        <T dim center>{strings.friends.onboardingBody}</T>
      </Screen>
    );
  }
  if (step < pages.length) {
    const page = pages[step]!;
    return (
      <Screen
        center
        footer={
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.s, marginBottom: space.m }} accessibilityElementsHidden>
              {pages.map((_, i) => (
                <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === step ? theme.glow : theme.line }} />
              ))}
            </View>
            <Button kind="primary" label={strings.common.next} onPress={() => setStep(step + 1)} />
          </>
        }
      >
        {top}
        <View style={{ alignSelf: 'center', width: 120, height: 120, borderRadius: 60, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={ICONS[step]!} size={52} color={theme.glow} />
        </View>
        <T variant="title" center>{page.title}</T>
        <T dim center>{page.body}</T>
      </Screen>
    );
  }
  if (step === pages.length) {
    return (
      <Screen
        center
        footer={
          <>
            <Button kind="primary" label={strings.onboarding.allowPhotos} busy={busy} onPress={() => void allowPhotos()} />
            <Button kind="plain" label={strings.onboarding.withoutPhotos} onPress={finish} />
          </>
        }
      >
        {top}
        <T variant="title" center>{strings.onboarding.photosTitle}</T>
        <T dim center>{strings.onboarding.photosBody}</T>
      </Screen>
    );
  }
  return (
    <Screen
      center
      footer={
        <Button
          kind="primary"
          label={strings.onboarding.start}
          onPress={() => {
            settings.set('lookBackFrom', lookBackStart(lookBack, clock.now()));
            scan();
            finish();
          }}
        />
      }
    >
      {top}
      <T variant="title" center>{strings.onboarding.lookBackTitle}</T>
      <LookBackChoice value={lookBack} onChange={setLookBack} />
    </Screen>
  );
}
