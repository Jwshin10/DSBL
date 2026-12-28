import { Camera } from 'expo-camera';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Pressable, Switch, View } from 'react-native';

import { lookBackStart } from '@/core/scan';
import { tuning } from '@/core/tuning';
import { useAppActive, useData, useFriends, useGate, useLocationState } from '@/features/hooks';
import { askToTurnOff, askToTurnOn, backupStatus } from '@/features/friends/backup';
import { turnOnArrivals } from '@/features/map/ArrivalOffer';
import { MapFilterSheet } from '@/features/map/MapFilterSheet';
import { LookBackChoice } from '@/features/onboarding/LookBackChoice';
import {
  clock, eraseEverything, friends, geocoder, ignored, photos, refreshArrivals, scan, settings, storageUsed,
} from '@/services/app';
import { location } from '@/services/native/location';
import { developerTools, inExpoGo, openPhoneSettings } from '@/services/native/system';
import { strings } from '@/strings';
import { Button, Card, Icon, Screen, Sheet, space, T, useTheme } from '@/ui';
import { formatBytes, formatDate, formatDistance } from '@/ui/format';

import { AppearanceChoice } from './AppearanceChoice';

const s = strings.settings;

export function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { places } = useGate();
  const alerts = useData(() => settings.get('arrivalAlerts'));
  const saveCaptures = useData(() => settings.get('saveCapturesToPhotos'));
  const mapFilter = useData(() => settings.get('mapFilter'));
  const glowFar = useData(() => settings.get('glowFar'));
  const [filtering, setFiltering] = useState(false);
  const preferGallery = useData(() => settings.get('preferGallery'));
  const lookBackFrom = useData(() => settings.get('lookBackFrom'));
  const areas = useData(ignored.all);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noFix, setNoFix] = useState(false);
  // Counted again when places change.
  const used = useData(storageUsed);

  async function addHere() {
    const fix = location.currentFix();
    setNoFix(!fix);
    if (!fix) return;
    const at = { latitude: fix.latitude, longitude: fix.longitude };
    const area = await geocoder.describe(at);
    ignored.add({ ...at, name: area?.name ?? null, radius: tuning.ignoredAreaRadius });
  }

  function confirmErase() {
    Alert.alert(s.deleteAllTitle, s.deleteAllBody, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: s.deleteAllConfirm,
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          eraseEverything()
            // The map sends a fresh start to onboarding.
            .then(() => router.dismissAll())
            .catch(() => Alert.alert(strings.common.somethingWrong, friends.getSnapshot().accountID ? s.deleteAllOffline : undefined))
            .finally(() => setBusy(false));
        },
      },
    ]);
  }

  return (
    <Screen>
      <Section title={s.appearance}>
        <AppearanceChoice />
      </Section>

      <Section title={s.permissions}>
        <Permissions />
      </Section>

      <Section title={s.notifications}>
        <Toggle
          label={s.arrivals}
          body={inExpoGo ? strings.common.needsFullBuild : s.arrivalsBody}
          value={alerts}
          disabled={inExpoGo}
          onChange={(on) => {
            if (on) return void turnOnArrivals();
            settings.set('arrivalAlerts', false);
            refreshArrivals();
          }}
        />
      </Section>

      <Section title={s.memories}>
        <Row label={strings.map.filter} value={strings.map.filters[mapFilter]} onPress={() => setFiltering(true)} />
        <Toggle
          label={s.glowFar}
          body={s.glowFarBody(formatDistance(tuning.viewRadius))}
          value={glowFar}
          onChange={(v) => settings.set('glowFar', v)}
        />
        <Toggle label={s.saveCaptures} value={saveCaptures} onChange={(v) => settings.set('saveCapturesToPhotos', v)} />
        <Toggle label={s.preferGallery} body={s.preferGalleryBody} value={preferGallery} onChange={(v) => settings.set('preferGallery', v)} />
        <Row
          label={s.lookBack}
          value={
            lookBackFrom === null ? s.status.undetermined
            : lookBackFrom === 0 ? strings.onboarding.lookBack.everything
            : formatDate(lookBackFrom)
          }
          onPress={() => setChoosing(true)}
        />
        <Row label={s.correct} onPress={() => router.push('/correct')} />
      </Section>

      <Backup />

      <Section title={s.ignored}>
        {areas.length === 0 && <T dim variant="small">{s.ignoredEmpty}</T>}
        {areas.map((area) => (
          <View key={area.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <T style={{ flex: 1 }}>{area.name ?? strings.common.unnamedPlace}</T>
            <Button kind="plain" label={s.remove} onPress={() => ignored.remove(area.id)} />
          </View>
        ))}
        <Button icon="location.fill" label={s.addHere} onPress={() => void addHere()} />
        {noFix && <T dim variant="small">{s.addHereFailed}</T>}
      </Section>

      <Section title={s.storage}>
        <Row label={s.storageUsed} value={`${formatBytes(used)} · ${strings.common.memories(places.reduce((n, p) => n + (p.friend ? 0 : p.memoryCount), 0))}`} />
      </Section>

      <Section title={s.privacy}>
        <T dim>{s.privacyBody}</T>
      </Section>

      <Button kind="danger" icon="trash" label={s.deleteAll} busy={busy} onPress={confirmErase} />
      {developerTools && <Button kind="plain" icon="hammer" label={s.developer} onPress={() => router.push('/developer')} />}

      <MapFilterSheet visible={filtering} onClose={() => setFiltering(false)} />
      <Sheet visible={choosing} onClose={() => setChoosing(false)}>
        <T variant="heading" color={theme.text}>{strings.onboarding.lookBackTitle}</T>
        <LookBackChoice
          value={null}
          onChange={(choice) => {
            setChoosing(false);
            settings.set('lookBackFrom', lookBackStart(choice, clock.now()));
            // Look at everything in the new range again. Answered photos stay answered.
            settings.set('lastScanAt', null);
            scan();
          }}
        />
      </Sheet>
    </Screen>
  );
}

function Backup() {
  const router = useRouter();
  const { configured, overview, backup } = useFriends();
  if (!configured) return null;
  return (
    <Section title={s.backup}>
      {overview?.username ? (
        <>
          <Toggle
            label={s.backUp}
            body={s.backUpBody}
            value={backup.on}
            onChange={(on) => (on ? askToTurnOn() : askToTurnOff(backup.restoring !== 0))}
          />
          {backupStatus(backup, overview.backup).map((line) => (
            <T key={line} dim variant="small">{line}</T>
          ))}
        </>
      ) : (
        <>
          <T dim>{s.backUpBody}</T>
          <Button label={s.backUpSignIn} onPress={() => router.push('/friends')} />
        </>
      )}
    </Section>
  );
}

function Permissions() {
  const active = useAppActive();
  const where = useLocationState();
  const [status, setStatus] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!active) return;
    const simple = (p: { granted: boolean; status: string }) =>
      p.granted ? s.status.full : p.status === 'undetermined' ? s.status.undetermined : s.status.denied;
    void Promise.all([
      photos.access(),
      Camera.getCameraPermissionsAsync(),
      Camera.getMicrophonePermissionsAsync(),
      Notifications.getPermissionsAsync(),
    ]).then(([library, camera, microphone, notifications]) =>
      setStatus({
        photos: s.status[library],
        camera: simple(camera),
        microphone: simple(microphone),
        notifications: simple(notifications),
      }),
    );
  }, [active]);
  const place =
    where.permission !== 'granted' ? s.status[where.permission]
    : !where.precise ? s.status.approximate
    : where.background ? s.status.always
    : s.status.whenInUse;
  return (
    <>
      <Row label={s.photos} value={status.photos} />
      <Row label={s.location} value={place} />
      <Row label={s.camera} value={status.camera} />
      <Row label={s.microphone} value={status.microphone} />
      <Row label={s.notifications} value={status.notifications} />
      <Button label={strings.common.openSettings} onPress={openPhoneSettings} />
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <T variant="heading">{title}</T>
      <Card>{children}</Card>
    </View>
  );
}

function Row({ label, value, onPress }: { label: string; value?: string; onPress?: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={onPress}
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s, minHeight: 32 }}
    >
      <T style={{ flexGrow: 1 }}>{label}</T>
      {value && <T dim>{value}</T>}
      {onPress && <Icon name="chevron.right" size={14} color={theme.secondary} />}
    </Pressable>
  );
}

function Toggle({
  label, body, value, disabled, onChange,
}: {
  label: string;
  body?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {body && <T dim variant="small">{body}</T>}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: theme.sea }}
        accessibilityLabel={label}
        accessibilityHint={body}
      />
    </View>
  );
}
