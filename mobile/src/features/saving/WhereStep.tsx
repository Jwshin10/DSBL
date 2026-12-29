import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import type { Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { locationHint } from '@/core/moments';
import { time } from '@/core/tuning';
import type { Coordinate, LocationSource } from '@/core/types';
import { useAreaName, useLocationState } from '@/features/hooks';
import { LiveMap, MapIcons, MapTint, NO_ZOOM_LIMIT } from '@/features/map/MapIcons';
import { useLiveMap } from '@/features/map/useLiveMap';
import { usePhoneMarker, YouAreHere } from '@/features/map/YouAreHere';
import { geocoder, suggestions } from '@/services/app';
import { location } from '@/services/native/location';
import { strings } from '@/strings';
import { Button, Icon, Input, Screen, space, T, TopBar, useTheme } from '@/ui';

export type Spot = {
  at: Coordinate;
  source: LocationSource;
  accuracy: number | null;
  name: string | null;
};

/** "Where was this?" Every way to give a memory a location. Nothing is applied silently. */
export function WhereStep({
  title = strings.where.title, body, capturedAt, start, onPick, onSkip, skipLabel, onClose, children,
}: {
  title?: string;
  body?: string;
  /** When it was taken, to suggest where nearby photos were. */
  capturedAt?: number | null;
  /** Where the map opens. */
  start?: Coordinate | null;
  onPick: (spot: Spot) => void;
  onSkip?: () => void;
  skipLabel?: string;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  useLocationState();
  const [text, setText] = useState('');
  const [search, setSearch] = useState<
    | { state: 'idle' | 'busy' | 'failed' }
    | { state: 'done'; results: (Coordinate & { label: string })[] }
  >({ state: 'idle' });
  const [pinning, setPinning] = useState(false);
  const [noFix, setNoFix] = useState(false);
  /** The latest search asked for, as answers can arrive out of order. */
  const searches = useRef(0);

  const hint = useMemo(
    () =>
      capturedAt == null
        ? null
        : locationHint(
            capturedAt,
            suggestions.near(capturedAt - 2 * time.HOUR, capturedAt + 2 * time.HOUR),
          ),
    [capturedAt],
  );
  const hintName = useAreaName(hint?.coordinate ?? null);

  async function runSearch() {
    const query = text.trim();
    if (!query) return;
    Keyboard.dismiss();
    setSearch({ state: 'busy' });
    const mine = ++searches.current;
    let next: typeof search;
    try {
      next = { state: 'done', results: await geocoder.search(query) };
    } catch {
      next = { state: 'failed' };
    }
    if (mine === searches.current) setSearch(next);
  }

  async function hereNow() {
    if (!location.usable()) {
      try {
        await location.request();
        await location.start();
      } catch {
        // Such as with Location Services off for the whole phone.
        return setNoFix(true);
      }
    }
    const fix = location.currentFix();
    if (!fix) return setNoFix(true);
    onPick({
      at: { latitude: fix.latitude, longitude: fix.longitude },
      source: 'currentLocation',
      accuracy: fix.accuracy,
      name: null,
    });
  }

  if (pinning) {
    return (
      <PinMap
        start={start ?? hint?.coordinate ?? location.currentFix()}
        onClose={() => setPinning(false)}
        onPick={(at) => onPick({ at, source: 'userPicked', accuracy: null, name: null })}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <TopBar title={title} onClose={onClose} />
      <Screen>
        {body && <T dim>{body}</T>}
        {children}
        {hint && (
          <View style={{ gap: space.s }}>
            <T>
              {strings.where.hint(
                hintName ?? strings.common.unnamedPlace,
                Math.abs(hint.differenceMs) / time.MINUTE,
                hint.differenceMs < 0,
              )}
            </T>
            <Button
              kind="primary"
              icon="check"
              label={strings.where.hintYes}
              onPress={() =>
                onPick({ at: hint.coordinate, source: 'userPicked', accuracy: null, name: hintName })
              }
            />
          </View>
        )}
        <Button icon="here" label={strings.where.hereNow} onPress={() => void hereNow()} />
        {noFix && <T dim variant="small">{strings.where.hereUnavailable}</T>}
        <Button icon="place" label={strings.where.dropPin} onPress={() => setPinning(true)} />
        <Input
          value={text}
          onChangeText={setText}
          placeholder={strings.where.search}
          accessibilityLabel={strings.where.search}
          returnKeyType="search"
          onSubmitEditing={() => void runSearch()}
          autoCorrect={false}
        />
        {search.state === 'busy' && <ActivityIndicator accessibilityLabel={strings.where.searching} />}
        {search.state === 'failed' && <T dim>{strings.where.searchFailed}</T>}
        {search.state === 'done' && search.results.length === 0 && <T dim>{strings.where.noResults}</T>}
        {search.state === 'done' &&
          search.results.map((r, i) => (
            <Button
              key={i}
              icon="pin"
              label={r.label}
              onPress={() =>
                onPick({
                  at: { latitude: r.latitude, longitude: r.longitude },
                  source: 'userPicked',
                  accuracy: null,
                  name: r.label,
                })
              }
            />
          ))}
        {onSkip && <Button kind="plain" label={skipLabel ?? strings.where.skip} onPress={onSkip} />}
      </Screen>
    </View>
  );
}

const PIN = 48;

function PinMap({
  start, onPick, onClose,
}: {
  start: Coordinate | null;
  onPick: (at: Coordinate) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const center = useRef<Coordinate | null>(start);
  const phoneMarker = usePhoneMarker();
  const { map, state, events } = useLiveMap();
  const [ready, setReady] = useState(start !== null);
  const initial: Region | undefined = start
    ? { ...start, latitudeDelta: 0.005, longitudeDelta: 0.005 }
    : undefined;
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <TopBar title={strings.where.dropPin} onClose={onClose} />
      <View style={{ flex: 1 }}>
        <LiveMap
          ref={map}
          style={StyleSheet.absoluteFill}
          initialRegion={initial}
          maxZoomLevel={NO_ZOOM_LIMIT}
          mapType="mutedStandard"
          showsUserLocation={phoneMarker}
          pitchEnabled={false}
          rotateEnabled={false}
          {...events}
          onRegionChangeComplete={(region: Region, details?: { isGesture?: boolean }) => {
            events.onRegionChangeComplete(region);
            center.current = { latitude: region.latitude, longitude: region.longitude };
            // Without a start, the first region is a whole country, not a choice.
            if (details?.isGesture || region.latitudeDelta < 0.1) setReady(true);
          }}
        />
        <MapTint />
        <MapIcons state={state}>
          <YouAreHere />
        </MapIcons>
        <View pointerEvents="none" style={styles.pin}>
          <Icon name="pin" size={PIN} />
          {/* The tip of the pin, not its middle, marks the spot. The drawing ends a pixel above its edge. */}
          <View style={{ height: PIN * (14 / 16) }} />
        </View>
      </View>
      <View style={{ padding: space.m, paddingBottom: insets.bottom + space.m, gap: space.m }}>
        <T dim center>{strings.where.pinHint}</T>
        <Button
          kind="primary"
          label={strings.where.usePin}
          disabled={!ready}
          onPress={() => center.current && onPick(center.current)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pin: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
