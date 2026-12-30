import { useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { howLongAgo } from '@/core/dates';
import { bearing } from '@/core/geo';
import { tuning } from '@/core/tuning';
import { atSpot, brightness } from '@/core/unlock';
import { useAppActive, useData, useGate, useScreenReader } from '@/features/hooks';
import { clock, loadFriendPlace, settings } from '@/services/app';
import { aimAvailable } from '@/services/native/aim';
import { openPhoneSettings } from '@/services/native/system';
import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, darkTheme, Message, RoundButton, Screen, space, T } from '@/ui';
import { formatToGo } from '@/ui/format';

import { CameraCards, type NearPlace } from './CameraCards';
import { Gallery } from './Gallery';
import { useOpenMemories } from './useOpenMemories';
import { Viewer } from './Viewer';

/** The same list each time, so nothing is worked out again with every fix. */
const NOWHERE: NearPlace[] = [];

/** Seeing open memories where they happened, or as a gallery without the camera. */
export function LookScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const active = useAppActive();
  const screenReader = useScreenReader();
  const preferGallery = useData(() => settings.get('preferGallery'));
  const memories = useOpenMemories();
  const { places, fix } = useGate();
  const friendPlaces = places.filter((p) => p.open && p.friend);
  const near = useMemo(
    () => {
      const found = fix ? places.filter((p) => p.near || p.fetched === 'loading') : [];
      if (!fix || found.length === 0) return NOWHERE;
      return found.slice(0, tuning.cardsPerSet).map((p): NearPlace => ({
        id: p.id,
        owner: p.friend?.username ?? null,
        heading: bearing(fix, p.coordinate),
        togo: p.near ? formatToGo(p.distance!) : null,
        light: p.near ? brightness(p.distance!) : 1,
        checking: atSpot(p),
      }));
    },
    [fix, places],
  );
  const [camera, askForCamera, readCamera] = useCameraPermissions();
  const [sensors, setSensors] = useState<boolean | null>(null);
  /** The user's choice on this visit. */
  const [chosen, setChosen] = useState<'camera' | 'gallery' | null>(null);
  const [set, setSet] = useState(0);
  /** Orbs tapped on this visit, which now show their card. */
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const [viewing, setViewing] = useState<OpenMemory | null>(null);
  const closeViewer = useCallback(() => setViewing(null), []);
  // Full pages aren't redrawn with every fix, only when how long ago something was reads differently.
  const now = clock.now();
  const ago = (m: OpenMemory) => strings.ago(howLongAgo(m.capturedAt, now));
  const reveal = useCallback((id: string) => setRevealed((ids) => new Set(ids).add(id)), []);

  const wantsGallery = chosen ? chosen === 'gallery' : preferGallery || screenReader;
  const cameraOn = camera?.granted ?? false;
  // It may have been turned on in iPhone Settings meanwhile.
  useEffect(() => {
    if (active) void readCamera();
  }, [active, readCamera]);
  useEffect(() => {
    if (!wantsGallery && cameraOn && sensors === null) void aimAvailable().then(setSensors);
  }, [cameraOn, sensors, wantsGallery]);

  // Walking away lets you finish what you're watching. Leaving the app doesn't.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') setViewing(null);
    });
    return () => subscription.remove();
  }, []);

  const sets = Math.max(1, Math.ceil(memories.length / tuning.cardsPerSet));
  const page = Math.min(set, sets - 1);
  const from = page * tuning.cardsPerSet;
  const shown = useMemo(() => memories.slice(from, from + tuning.cardsPerSet), [from, memories]);

  const refused = camera?.canAskAgain === false && !cameraOn;
  const gallery = wantsGallery || refused || sensors === false;
  // Someone who prefers the gallery, or uses VoiceOver, isn't missing the camera.
  const cameraOff = refused && !preferGallery && !screenReader;
  const empty = memories.length === 0;
  const asking = !gallery && camera !== null && !cameraOn;

  const canSwitch = !asking && cameraOn && sensors !== false && !screenReader;

  function body() {
    if (empty && gallery && friendPlaces.some((p) => p.fetched === 'loading')) {
      return (
        <Screen center>
          <ActivityIndicator size="large" />
          <T center>{strings.look.fetching}</T>
          <Button kind="plain" label={strings.common.close} onPress={() => router.back()} />
        </Screen>
      );
    }
    const failed = friendPlaces.filter((p) => p.fetched === 'failed');
    if (empty && failed.length > 0) {
      return (
        <Screen center>
          <Message title={strings.look.fetchFailed} body={strings.look.fetchFailedBody}>
            <Button kind="primary" label={strings.common.tryAgain} onPress={() => failed.forEach((p) => loadFriendPlace(p.id))} />
            <Button kind="plain" label={strings.common.close} onPress={() => router.back()} />
          </Message>
        </Screen>
      );
    }
    // The camera stays on while the user walks, even past the last memory.
    if (empty && gallery) {
      const [closest] = near;
      return (
        <Screen center>
          <Message
            title={closest ? strings.map.closeTitle : strings.look.lockedTitle}
            body={
              closest?.checking
                ? strings.look.checking
                : closest?.togo ? strings.look.closer(closest.togo) : strings.look.lockedBody
            }
          >
            {cameraOff && (
              <>
                <T center>{strings.look.cameraOff}</T>
                <Button label={strings.common.openSettings} onPress={openPhoneSettings} />
              </>
            )}
            {canSwitch && <Button kind="primary" label={strings.look.camera} onPress={() => setChosen('camera')} />}
            <Button kind={canSwitch ? 'plain' : 'primary'} label={strings.common.done} onPress={() => router.back()} />
          </Message>
        </Screen>
      );
    }
    if (asking) {
      return (
        <Screen center>
          <Message title={strings.look.askTitle} body={strings.look.askBody}>
            <Button kind="primary" icon="camera" label={strings.look.allowCamera} onPress={() => void askForCamera()} />
            <Button label={strings.look.useGallery} onPress={() => setChosen('gallery')} />
          </Message>
        </Screen>
      );
    }
    if (gallery) return <Gallery memories={memories} ages={memories.map(ago).join()} cameraOff={cameraOff} />;
    if (!camera || sensors === null) return <View style={{ flex: 1, backgroundColor: '#000' }} />;
    // Leaving the app stops the camera and the sensors.
    if (!active) return <View style={{ flex: 1, backgroundColor: '#000' }} />;
    return (
      <CameraCards
        memories={shown}
        near={near}
        revealed={revealed}
        paused={viewing !== null}
        onReveal={reveal}
        onOpen={setViewing}
      />
    );
  }

  const isMessage = empty && (gallery || friendPlaces.some((p) => p.fetched === 'failed'));
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {body()}
      {!asking && !isMessage && (
        <View style={[styles.top, { top: insets.top + space.s }]} pointerEvents="box-none">
          <RoundButton
            icon="close" size={44} theme={darkTheme} background={darkTheme.raised}
            label={strings.common.close} onPress={() => router.back()}
          />
          {canSwitch && (
            <RoundButton
              icon={gallery ? 'viewfinder' : 'gallery'}
              size={44}
              theme={darkTheme} background={darkTheme.raised}
              label={gallery ? strings.look.camera : strings.look.gallery}
              onPress={() => setChosen(gallery ? 'camera' : 'gallery')}
            />
          )}
        </View>
      )}
      {!gallery && !asking && !empty && sets > 1 && (
        <View style={[styles.next, { bottom: insets.bottom + space.m }]} pointerEvents="box-none">
          <Button
            theme={darkTheme}
            icon="next"
            hint={strings.look.showNext}
            label={strings.look.nextSet(from + 1, from + shown.length, memories.length)}
            onPress={() => setSet((page + 1) % sets)}
          />
        </View>
      )}
      {viewing && <Viewer memory={viewing} age={ago(viewing)} onClose={closeViewer} />}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: space.m, right: space.m, flexDirection: 'row', justifyContent: 'space-between' },
  next: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
