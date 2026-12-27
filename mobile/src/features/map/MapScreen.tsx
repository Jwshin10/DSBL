import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import MapView, { type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tuning } from '@/core/tuning';
import { useData, useGate, useLocationState } from '@/features/hooks';
import { useMoments } from '@/features/suggestions/moments';
import { useOldPhotosHere } from '@/features/suggestions/oldPhotos';
import { OldPhotosCard, useOpenOldPhotos } from '@/features/suggestions/OldPhotosCard';
import { gate, refreshArrivals, settings } from '@/services/app';
import { location } from '@/services/native/location';
import { inExpoGo, openPhoneSettings } from '@/services/native/system';
import { strings } from '@/strings';
import { Button, Card, RoundButton, Sheet, space, T, useTheme } from '@/ui';
import { formatDistance } from '@/ui/format';

import { ArrivalOffer } from './ArrivalOffer';
import { mapFocus } from './focus';
import { Pin } from './Pin';
import { PlaceSheet } from './PlaceSheet';
import { ReturnOverlay } from './ReturnOverlay';
import { usePhoneMarker, YouAreHere } from './YouAreHere';

const CLOSE_UP = { latitudeDelta: 0.008, longitudeDelta: 0.008 };
/** Within this, the card counts down the last stretch. */
const NEARLY = 300;

export function MapScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { places, fix } = useGate();
  const phoneMarker = usePhoneMarker();
  const moments = useMoments();
  const showPins = useData(() => settings.get('showPins'));
  const map = useRef<MapView>(null);
  const centred = useRef(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [returnedTo, setReturnedTo] = useState<string | null>(null);

  // Start where the memories are, unless that is hidden, then move to the user once.
  const [initialRegion] = useState<Region | undefined>(() => {
    const first = settings.get('showPins') ? gate.getSnapshot().places[0] : undefined;
    return first && { ...first.coordinate, ...CLOSE_UP };
  });
  useEffect(() => {
    if (!fix || centred.current) return;
    centred.current = true;
    map.current?.animateToRegion({ latitude: fix.latitude, longitude: fix.longitude, ...CLOSE_UP });
  }, [fix]);

  const focus = useCallback((id: string) => {
    const place = gate.getSnapshot().places.find((p) => p.id === id);
    if (!place) return;
    centred.current = true;
    map.current?.animateToRegion({ ...place.coordinate, ...CLOSE_UP });
  }, []);
  useEffect(() => {
    const waiting = mapFocus.take();
    if (waiting) focus(waiting);
    return mapFocus.subscribe(focus);
  }, [focus]);

  useEffect(
    () =>
      gate.onReturn((ids) => {
        const names = gate
          .getSnapshot()
          .places.filter((p) => ids.includes(p.id))
          .map((p) => p.name ?? strings.common.unnamedPlace);
        setReturnedTo(names.join(', '));
      }),
    [],
  );

  const select = useCallback((id: string) => setSelected(id), []);
  // The marker can cover the pin of the place you're at, so it opens that pin. Nearest comes first.
  const here = places[0];
  const selectHere = () => {
    if (!here || here.distance === null || here.distance > tuning.unlockRadius) return;
    if (showPins || here.open) select(here.id);
  };
  const next = useRef<Href | null>(null);
  const go = (to: Href) => {
    next.current = to;
    setAdding(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        userInterfaceStyle={theme.dark ? 'dark' : 'light'}
        showsUserLocation={phoneMarker}
        showsCompass={false}
        mapPadding={{ top: insets.top + 60, left: 0, right: 0, bottom: 200 }}
        accessibilityLabel={strings.map.title}
      >
        {showPins &&
          places.map((place) => (
            <Pin key={place.id} place={place} selected={selected === place.id} onPress={select} />
          ))}
        <YouAreHere onPress={selectHere} />
      </MapView>

      <View style={[styles.top, { top: insets.top + space.s }]} pointerEvents="box-none">
        <RoundButton
          icon="photo.on.rectangle.angled"
          size={46}
          badge={moments.length}
          label={moments.length ? strings.map.suggestionsWaiting(moments.length) : strings.map.suggestions}
          onPress={() => router.push('/suggestions')}
        />
        <RoundButton icon="gearshape" size={46} label={strings.map.settings} onPress={() => router.push('/settings')} />
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.s }]} pointerEvents="box-none">
        <View style={styles.tools} pointerEvents="box-none">
          <View style={{ gap: space.m }} pointerEvents="box-none">
            {places.length > 0 && (
              <RoundButton
                icon={showPins ? 'eye' : 'eye.slash'}
                size={46}
                label={showPins ? strings.map.hidePins : strings.map.showPins}
                onPress={() => settings.set('showPins', !showPins)}
              />
            )}
            <RoundButton
              icon="location.fill"
              size={46}
              label={strings.map.showMe}
              disabled={!fix}
              onPress={() =>
                fix && map.current?.animateToRegion({ latitude: fix.latitude, longitude: fix.longitude, ...CLOSE_UP })
              }
            />
          </View>
          <RoundButton
            icon="plus"
            size={60}
            background={theme.glow}
            tint={theme.onGlow}
            label={strings.map.add}
            onPress={() => setAdding(true)}
          />
        </View>
        <StatusCard />
      </View>

      <PlaceSheet place={places.find((p) => p.id === selected) ?? null} onClose={() => setSelected(null)} />
      <Sheet
        visible={adding}
        onClose={() => setAdding(false)}
        onClosed={() => {
          if (next.current) router.push(next.current);
          next.current = null;
        }}
      >
        <T variant="heading">{strings.add.title}</T>
        <Button icon="camera.fill" label={strings.add.photo} onPress={() => go('/capture?mode=photo')} />
        <Button icon="video.fill" label={strings.add.video} onPress={() => go('/capture?mode=video')} />
        <Button icon="note.text" label={strings.add.note} onPress={() => go('/capture?mode=note')} />
        <Button icon="photo.on.rectangle" label={strings.add.fromPhotos} onPress={() => go('/add')} />
      </Sheet>
      {returnedTo && <ReturnOverlay name={returnedTo} onDone={() => setReturnedTo(null)} />}
    </View>
  );
}

/** The card at the bottom: what is open, how far the nearest place is, or what is in the way. */
function StatusCard() {
  const router = useRouter();
  const { places, status } = useGate();
  const { permission, servicesOn, fake } = useLocationState();
  const offered = useData(() => settings.get('arrivalOffered') || settings.get('arrivalAlerts'));
  const showPins = useData(() => settings.get('showPins'));
  const open = useMemo(() => places.filter((p) => p.open), [places]);
  const oldPhotos = useOldPhotosHere();
  const openOldPhotos = useOpenOldPhotos();

  if (open.length > 0) {
    return (
      <Card>
        <View style={{ gap: 2 }}>
          <T variant="heading">
            {strings.map.openHere(open.map((p) => p.name ?? strings.common.unnamedPlace))}
          </T>
          <T dim>{strings.map.openHint}</T>
        </View>
        <Button kind="primary" icon="sparkles" label={strings.map.lookAround} onPress={() => router.push('/look')} />
        {oldPhotos && !oldPhotos.everyday && (
          <Button
            icon="photo.on.rectangle.angled"
            label={strings.oldPhotos.alsoHere(oldPhotos.assets.length)}
            onPress={() => openOldPhotos(oldPhotos)}
          />
        )}
      </Card>
    );
  }
  if (!fake && permission === 'undetermined') {
    return (
      <Card>
        <T variant="heading">{strings.map.askTitle}</T>
        <T dim>{strings.map.askBody}</T>
        <Button kind="primary" icon="location.fill" label={strings.map.allowLocation} onPress={() => void allowLocation()} />
      </Card>
    );
  }
  if (!fake && (permission === 'denied' || !servicesOn)) {
    return (
      <Card>
        <T variant="heading">{strings.map.deniedTitle}</T>
        <T dim>{strings.map.deniedBody}</T>
        <Button label={strings.common.openSettings} onPress={openPhoneSettings} />
      </Card>
    );
  }
  if (oldPhotos) return <OldPhotosCard here={oldPhotos} />;
  if (places.length === 0) {
    return (
      <Card>
        <T variant="heading">{strings.map.emptyTitle}</T>
        <T dim>{strings.map.emptyBody}</T>
      </Card>
    );
  }
  if (!offered && !inExpoGo) return <ArrivalOffer />;
  if (status === 'approximate') {
    return (
      <Card>
        <T variant="heading">{strings.map.approximateTitle}</T>
        <T dim>{strings.map.approximateBody}</T>
        <Button label={strings.common.openSettings} onPress={openPhoneSettings} />
      </Card>
    );
  }
  const nearest = places[0]!;
  const near = nearest.distance !== null && nearest.distance <= NEARLY;
  // How accurate the location is only matters once there is something to open nearby.
  if (status === 'inaccurate' && near) {
    return (
      <Card>
        <T variant="heading">{strings.map.inaccurateTitle}</T>
        <T dim>{strings.map.inaccurateBody}</T>
      </Card>
    );
  }
  if (nearest.distance === null || (status === 'searching' && near)) {
    return (
      <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
        <ActivityIndicator />
        <View style={{ flex: 1 }}>
          <T variant="heading">{strings.map.findingTitle}</T>
          <T dim>{strings.map.findingBody}</T>
        </View>
      </Card>
    );
  }
  // The nearest place's name and distance would give its location away.
  if (!showPins) {
    return (
      <Card>
        <T variant="heading">{strings.map.hiddenTitle}</T>
        <T dim>{strings.map.hiddenBody}</T>
      </Card>
    );
  }
  const toGo = Math.max(0, nearest.distance - tuning.unlockRadius);
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <T dim variant="small">{strings.map.nearest}</T>
        <T variant="heading">{nearest.name ?? strings.common.unnamedPlace}</T>
        <T dim>
          {near
            ? strings.map.nearly(formatDistance(toGo))
            : strings.map.away(formatDistance(nearest.distance))}
        </T>
      </View>
    </Card>
  );
}

async function allowLocation() {
  await location.request();
  await location.start();
  refreshArrivals();
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: space.m, right: space.m, flexDirection: 'row', justifyContent: 'space-between' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.m, gap: space.m },
  tools: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
});
