import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { defaultLookBack, lookBackStart, type LookBack } from '@/core/scan';
import { clock, friends, photos, scan, settings } from '@/services/app';
import { strings } from '@/strings';
import { Button, Icon, PixelDisc, Screen, space, T, useTheme } from '@/ui';

import { LookBackChoice } from './LookBackChoice';

const ICONS = ['place', 'lock', 'phone'] as const;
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
  const left = useRef(false);

  /** Friends come last, and only the first time. */
  function finish() {
    const { configured, accountID } = friends.getSnapshot();
    if (configured && !accountID && startAt !== 'photos') setAskFriends(true);
    else leave();
  }

  function leave(then?: '/friends') {
    // A second tap while the screen slides away would go back twice, or open Friends twice.
    if (left.current) return;
    left.current = true;
    settings.set('onboarded', true);
    if (router.canGoBack()) router.back();
    else router.replace('/');
    if (then) router.push(then);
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
              icon="friends"
              label={strings.friends.onboardingYes}
              onPress={() => leave('/friends')}
            />
            <Button kind="plain" label={strings.friends.onboardingNo} onPress={() => leave()} />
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
                <View key={i} style={{ width: i === step ? 20 : 8, height: 8, backgroundColor: i === step ? theme.text : theme.line }} />
              ))}
            </View>
            <Button kind="primary" label={strings.common.next} onPress={() => setStep(step + 1)} />
          </>
        }
      >
        {top}
        <View style={{ alignSelf: 'center', width: 140, height: 140, alignItems: 'center', justifyContent: 'center' }}>
          <PixelDisc size={140} fill={theme.surface} line={theme.line} shade={theme.shade} />
          <Icon name={ICONS[step]!} size={80} />
          <View style={{ position: 'absolute', left: -44, top: 0 }}>
            <Icon name="sparkles" size={48} />
          </View>
          <View style={{ position: 'absolute', right: -30, bottom: 8 }}>
            <Icon name="sparkles" size={32} />
          </View>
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
