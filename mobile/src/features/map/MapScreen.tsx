import * as Haptics from 'expo-haptics';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { MapPressEvent, Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isShown } from '@/core/friends';
import { approximate, areaGlows, GLOW_LEAST } from '@/core/glows';
import { iconScale, nearestOnScreen, pointsPerMetre, regionAround } from '@/core/mapFrame';
import { tuning } from '@/core/tuning';
import type { Coordinate } from '@/core/types';
import { useData, useFriends, useGate, useLocationState } from '@/features/hooks';
import { useArrivalsBlocked } from '@/features/useArrivalsBlocked';
import { useMoments } from '@/features/suggestions/moments';
import { gate, refreshArrivals, settings } from '@/services/app';
import { location } from '@/services/native/location';
import { developerTools, inExpoGo, openPhoneSettings } from '@/services/native/system';
import { createSignal } from '@/services/signal';
import type { PlaceView } from '@/services/unlockGate';
import { strings } from '@/strings';
import { Button, Card, PIXEL, RoundButton, Sheet, space, T, useTheme } from '@/ui';
import { formatDistance, formatToGo } from '@/ui/format';

import { AreaGlows } from './AreaGlows';
import { AreaSheet } from './AreaSheet';
import { ArrivalOffer, ArrivalsPaused } from './ArrivalOffer';
import { mapFocus } from './focus';
import { Fog } from './Fog';
import { MapFilterSheet } from './MapFilterSheet';
import { LiveMap, MapIcons, MapTint, NO_ZOOM_LIMIT } from './MapIcons';
import { MemoryHints } from './MemoryHints';
import { Pin } from './Pin';
import { PlaceSheet } from './PlaceSheet';
import { Reach } from './Reach';
import { ReturnOverlay } from './ReturnOverlay';
import { useLiveMap } from './useLiveMap';
import { usePhoneMarker, YouAreHere } from './YouAreHere';

const CLOSE_UP = { latitudeDelta: 0.008, longitudeDelta: 0.008 };
/** From side to side when zoomed in for walking (metres). With the user in the middle, the outer ring is just inside the screen. */
const ON_FOOT = 2.3 * tuning.viewRadius;
const onFoot = (at: Coordinate): Region => regionAround([at], ON_FOOT);
/** Within this, the card counts down the last stretch. */
const NEARLY = 300;
/** Within this, the map starts out zoomed in for walking. */
const WALKING = 150;

/** How close to the middle of a pin a tap must be (points). */
const TAP = 32;
/** The same for a glow at its full size. */
const TAP_GLOW = 55;

/** Out of sight, a place may be shown only roughly. */
const inSight = (place: PlaceView) => place.open || place.near;
/** Where the map may say a place is. */
const shownAt = (place: PlaceView, glowFar: boolean): Coordinate =>
  glowFar && !inSight(place) ? approximate(place.coordinate) : place.coordinate;

/** The same list for as long as only distances change, which they do with every fix. */
function useSteady(next: PlaceView[]): PlaceView[] {
  const [kept, setKept] = useState(next);
  if (kept === next || (kept.length === next.length && kept.every((p, i) => sameGlow(p, next[i]!)))) return kept;
  setKept(next);
  return next;
}

/** All that glows and the list behind one show. */
const sameGlow = (a: PlaceView, b: PlaceView) =>
  a.id === b.id && a.name === b.name && a.memoryCount === b.memoryCount &&
  a.coordinate.latitude === b.coordinate.latitude && a.coordinate.longitude === b.coordinate.longitude;

export function MapScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const { places, fix } = useGate();
  const phoneMarker = usePhoneMarker();
  const moments = useMoments();
  const filter = useData(() => settings.get('mapFilter'));
  const glowFar = useData(() => settings.get('glowFar'));
  const { configured, overview } = useFriends();
  const requests = overview?.incoming.length ?? 0;
  const { map, state, area, moveTo, events } = useLiveMap();
  const mapPadding = useMemo(() => ({ top: insets.top + 60, left: 0, right: 0, bottom: 200 }), [insets.top]);
  const centred = useRef(false);
  const [moved] = useState(() => createSignal());
  const pins = useMemo(() => places.filter((p) => isShown(filter, p.friend !== null)), [filter, places]);
  const [selected, setSelected] = useState<string | null>(null);
  // Later ones are drawn on top.
  const drawn = useMemo(() => {
    const height = (p: PlaceView) => (p.open ? 2 : p.id === selected ? 1 : 0);
    return pins.filter((p) => !glowFar || inSight(p)).sort((a, b) => height(a) - height(b));
  }, [glowFar, pins, selected]);
  const beyond = useSteady(useMemo(() => (glowFar ? pins.filter((p) => !inSight(p)) : []), [glowFar, pins]));
  const glows = useMemo(() => areaGlows(beyond, area), [area, beyond]);
  const hinted = useMemo(() => pins.map((p) => ({ ...p, coordinate: shownAt(p, glowFar) })), [glowFar, pins]);
  const [around, setAround] = useState<readonly string[]>([]);
  const inArea = useMemo(() => beyond.filter((p) => around.includes(p.id)), [around, beyond]);
  const [adding, setAdding] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [returnedTo, setReturnedTo] = useState<{ title: string; name: string } | null>(null);

  // Start where the memories are, unless that is hidden, then move to the user once.
  const [initialRegion] = useState<Region | undefined>(() => {
    const shown = settings.get('mapFilter');
    const first = gate.getSnapshot().places.find((p) => isShown(shown, p.friend !== null));
    return first && { ...shownAt(first, settings.get('glowFar')), ...CLOSE_UP };
  });
  useEffect(() => {
    if (!fix || centred.current) return;
    centred.current = true;
    const nearest = gate.getSnapshot().places[0]?.distance ?? Infinity;
    moveTo(nearest <= WALKING ? onFoot(fix) : { latitude: fix.latitude, longitude: fix.longitude, ...CLOSE_UP });
  }, [fix, moveTo]);

  // A light tap, once for each place that comes within sight.
  const noticed = useRef(new Set<string>());
  useEffect(() => {
    const fresh = places.filter((p) => p.near && !noticed.current.has(p.id));
    if (fresh.length === 0) return;
    fresh.forEach((p) => noticed.current.add(p.id));
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    AccessibilityInfo.announceForAccessibility(strings.map.closeTitle);
  }, [places]);

  const focus = useCallback((id: string) => {
    const place = gate.getSnapshot().places.find((p) => p.id === id);
    if (!place) return;
    centred.current = true;
    moveTo({ ...shownAt(place, settings.get('glowFar')), ...CLOSE_UP });
  }, [moveTo]);
  useEffect(() => {
    const waiting = mapFocus.take();
    if (waiting) focus(waiting);
    return mapFocus.subscribe(focus);
  }, [focus]);

  useEffect(
    () =>
      gate.onReturn((ids) => {
        const back = gate.getSnapshot().places.filter((p) => ids.includes(p.id));
        const [first] = back;
        if (!first) return;
        // The user may never have been to a friend's place before.
        const friend = back.every((p) => p.friend) ? first.friend : null;
        setReturnedTo({
          title: friend ? strings.map.returnFriend(friend.username) : strings.map.returnTitle,
          name: back.map((p) => p.name ?? strings.common.unnamedPlace).join(', '),
        });
      }),
    [],
  );

  /** Moves in on places out of sight, no closer than the map may say where they are. Never zooms out from one. */
  const visit = useCallback((ids: readonly string[]) => {
    const [first, ...others] = gate.getSnapshot().places
      .filter((p) => ids.includes(p.id) && !inSight(p))
      .map((p) => shownAt(p, settings.get('glowFar')));
    if (!first) return;
    centred.current = true;
    const now = state.frame.get();
    const across = now ? width / pointsPerMetre(now, first.latitude) : ON_FOOT;
    moveTo(regionAround([first, ...others], Math.min(ON_FOOT, across)));
  }, [moveTo, state, width]);
  const select = useCallback((id: string) => {
    setSelected(id);
    visit([id]);
  }, [visit]);
  const selectArea = useCallback((ids: string[]) => {
    if (ids.length === 1) return select(ids[0]!);
    setAround(ids);
    visit(ids);
  }, [select, visit]);
  // The user's dot can cover the pin of the place you're at, so it opens that pin. Nearest comes first.
  const selectHere = () => {
    const here = places.find((p) => p.open || isShown(filter, p.friend !== null));
    if (here && here.distance !== null && here.distance <= tuning.unlockRadius) setSelected(here.id);
  };
  const press = (event: MapPressEvent) => {
    const frame = state.frame.get();
    const point = event.nativeEvent.position;
    if (!frame || !point) return;
    const pin = nearestOnScreen(frame, point, drawn, TAP);
    if (pin) return select(pin.id);
    if (fix && !phoneMarker && nearestOnScreen(frame, point, [{ coordinate: fix }], TAP)) return selectHere();
    const reach = Math.max(TAP, TAP_GLOW * iconScale(pointsPerMetre(frame, event.nativeEvent.coordinate.latitude), GLOW_LEAST));
    const glow = nearestOnScreen(frame, point, glows, reach);
    if (glow) selectArea(glow.placeIDs);
  };
  const next = useRef<Href | null>(null);
  const go = (to: Href) => {
    next.current = to;
    setAdding(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <LiveMap
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        maxZoomLevel={NO_ZOOM_LIMIT}
        mapType="mutedStandard"
        userInterfaceStyle={theme.dark ? 'dark' : 'light'}
        showsUserLocation={phoneMarker}
        showsCompass={false}
        mapPadding={mapPadding}
        // The icons on top only follow a flat map with north up.
        pitchEnabled={false}
        rotateEnabled={false}
        {...events}
        onRegionChangeComplete={(region: Region) => {
          events.onRegionChangeComplete(region);
          moved.emit();
        }}
        onPress={press}
        // Whoever is already looking around isn't moved once the location is found.
        onTouchMove={() => {
          centred.current = true;
        }}
        accessibilityLabel={strings.map.title}
      />
      <MapTint />
      <MapIcons state={state}>
        <AreaGlows glows={glows} onPress={selectArea} />
        <Reach />
        {drawn.map((place) => (
          <Pin key={place.id} place={place} selected={selected === place.id} onPress={select} />
        ))}
        <YouAreHere onPress={selectHere} />
      </MapIcons>
      <Fog />
      <MemoryHints map={map} places={hinted} moved={moved} />

      <View style={[styles.top, { top: insets.top + space.s }]} pointerEvents="box-none">
        <RoundButton
          icon="photos"
          size={46}
          badge={moments.length}
          label={moments.length ? strings.map.suggestionsWaiting(moments.length) : strings.map.suggestions}
          onPress={() => router.push('/suggestions')}
        />
        <View style={{ flexDirection: 'row', gap: space.m }} pointerEvents="box-none">
          {(configured || developerTools) && (
            <RoundButton
              icon="friends"
              size={46}
              badge={requests}
              label={requests ? strings.map.friendsWaiting(requests) : strings.map.friends}
              onPress={() => router.push('/friends')}
            />
          )}
          <RoundButton icon="settings" size={46} label={strings.map.settings} onPress={() => router.push('/settings')} />
        </View>
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.s }]} pointerEvents="box-none">
        <View style={styles.tools} pointerEvents="box-none">
          <View style={{ gap: space.m }} pointerEvents="box-none">
            {places.length > 0 && (
              <RoundButton
                icon={filter === 'none' ? 'eyeOff' : 'eye'}
                size={46}
                label={`${strings.map.filter}, ${strings.map.filters[filter]}`}
                onPress={() => setFiltering(true)}
              />
            )}
            <RoundButton
              icon="here"
              size={46}
              label={strings.map.showMe}
              disabled={!fix}
              onPress={() => fix && moveTo(onFoot(fix))}
            />
          </View>
          <RoundButton
            icon="plus"
            size={60}
            background={theme.glow}
            shade={theme.glowShade}
            tint={theme.onGlow}
            label={strings.map.add}
            onPress={() => setAdding(true)}
          />
        </View>
        <StatusCard onShow={focus} />
      </View>

      <PlaceSheet place={places.find((p) => p.id === selected) ?? null} onClose={() => setSelected(null)} />
      <AreaSheet places={inArea} onClose={() => setAround([])} onPick={select} />
      <Sheet
        visible={adding}
        onClose={() => setAdding(false)}
        onClosed={() => {
          if (next.current) router.push(next.current);
          next.current = null;
        }}
      >
        <T variant="heading">{strings.add.title}</T>
        <Button icon="camera" label={strings.add.photo} onPress={() => go('/capture?mode=photo')} />
        <Button icon="video" label={strings.add.video} onPress={() => go('/capture?mode=video')} />
        <Button icon="note" label={strings.add.note} onPress={() => go('/capture?mode=note')} />
        <Button icon="photos" label={strings.add.fromPhotos} onPress={() => go('/add')} />
      </Sheet>
      <MapFilterSheet visible={filtering} onClose={() => setFiltering(false)} />
      {returnedTo && <ReturnOverlay {...returnedTo} onDone={() => setReturnedTo(null)} />}
    </View>
  );
}

/** The card at the bottom: what is open, how far the nearest place is, or what is in the way. */
function StatusCard({ onShow }: { onShow: (placeID: string) => void }) {
  const router = useRouter();
  const { places, status, fix } = useGate();
  const { permission, servicesOn, fake } = useLocationState();
  const offered = useData(() => settings.get('arrivalOffered') || settings.get('arrivalAlerts'));
  const filter = useData(() => settings.get('mapFilter'));
  const blocked = useArrivalsBlocked();
  const pauseDismissed = useData(() => settings.get('arrivalPauseDismissed'));
  const open = useMemo(() => places.filter((p) => p.open), [places]);

  if (open.length > 0) {
    const friend = open.every((p) => p.friend) ? open[0]!.friend : null;
    return (
      <Card>
        <View style={{ gap: 2 }}>
          <T variant="heading">
            {strings.map.openHere(open.map((p) => p.name ?? strings.common.unnamedPlace))}
          </T>
          <T dim>{friend ? strings.map.openHintFriend(friend.username) : strings.map.openHint}</T>
        </View>
        <Button kind="primary" icon="camera" label={strings.map.lookAround} onPress={() => router.push('/look')} />
      </Card>
    );
  }
  const close = places.find((p) => p.near);
  if (close) {
    // Says nothing about which place, which may be hidden from the map.
    return (
      <Card>
        <View style={{ gap: 2 }}>
          <T variant="heading">{strings.map.closeTitle}</T>
          <T dim>{strings.map.closeBody(formatToGo(close.distance!))}</T>
        </View>
        <Button kind="primary" icon="camera" label={strings.map.lookAround} onPress={() => router.push('/look')} />
      </Card>
    );
  }
  if (!fake && permission === 'undetermined') {
    return (
      <Card>
        <T variant="heading">{strings.map.askTitle}</T>
        <T dim>{strings.map.askBody}</T>
        <Button kind="primary" icon="here" label={strings.map.allowLocation} onPress={() => void allowLocation()} />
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
  if (places.length === 0) {
    return (
      <Card>
        <T variant="heading">{strings.map.emptyTitle}</T>
        <T dim>{strings.map.emptyBody}</T>
      </Card>
    );
  }
  if (!offered && !inExpoGo) return <ArrivalOffer />;
  if (blocked && !pauseDismissed) return <ArrivalsPaused off={blocked} />;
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
  // How accurate the location is only matters if the user could be at a place already.
  const maybeHere =
    fix !== null && nearest.distance !== null && nearest.distance - fix.accuracy <= tuning.viewRadius;
  if (status === 'inaccurate' && maybeHere) {
    return (
      <Card>
        <T variant="heading">{strings.map.inaccurateTitle}</T>
        <T dim>{strings.map.inaccurateBody}</T>
      </Card>
    );
  }
  if (nearest.distance === null || (status === 'searching' && maybeHere)) {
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
  // A hidden place's name and distance would give its location away.
  const next = places.find((p) => isShown(filter, p.friend !== null));
  if (!next || next.distance === null) {
    return (
      <Card>
        <T variant="heading">
          {filter === 'mine' || filter === 'friends' ? strings.map.noneShownTitle[filter] : strings.map.hiddenTitle}
        </T>
        <T dim>{filter === 'none' ? strings.map.hiddenBody : strings.map.noneShownBody}</T>
      </Card>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={strings.map.nearestHint}
      onPress={() => onShow(next.id)}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card>
        <View style={{ gap: 2 }}>
          <T dim variant="small">{strings.map.nearest}</T>
          <T variant="heading">{next.name ?? strings.common.unnamedPlace}</T>
          <T dim>
            {next.distance <= NEARLY
              ? strings.map.nearly(formatToGo(next.distance))
              : strings.map.away(formatDistance(next.distance))}
          </T>
        </View>
      </Card>
    </Pressable>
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
  pressed: { transform: [{ translateY: PIXEL }] },
});
