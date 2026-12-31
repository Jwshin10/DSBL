import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import type { Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { locationHint } from '@/core/moments';
import { time, tuning } from '@/core/tuning';
import type { Coordinate, LocationSource } from '@/core/types';
import { useAreaName, useLocationState } from '@/features/hooks';
import { LiveMap, MapIcons, MapTint, NO_ZOOM_LIMIT } from '@/features/map/MapIcons';
import { useLiveMap } from '@/features/map/useLiveMap';
import { usePhoneMarker, YouAreHere } from '@/features/map/YouAreHere';
import { geocoder, suggestions } from '@/services/app';
import { location, type LocationState } from '@/services/native/location';
import { openPhoneSettings } from '@/services/native/system';
import { strings } from '@/strings';
import { Button, Icon, Input, Screen, space, T, TopBar, useTheme } from '@/ui';

export type Spot = {
  at: Coordinate;
  source: LocationSource;
  accuracy: number | null;
  name: string | null;
};

/** The iPhone setting that keeps "I'm here now" from ever working, if any. */
function blockedBy({ fake, permission, servicesOn, precise }: LocationState): 'off' | 'approximate' | null {
  if (fake) return null;
  if (permission !== 'granted' || !servicesOn) return 'off';
  return precise ? null : 'approximate';
}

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
  const blocked = blockedBy(useLocationState());
  const [text, setText] = useState('');
  const [search, setSearch] = useState<
    | { state: 'idle' | 'busy' | 'failed' }
    | { state: 'done'; results: (Coordinate & { label: string })[] }
  >({ state: 'idle' });
  const [pinning, setPinning] = useState(false);
  const [here, setHere] = useState<'waiting' | 'blocked' | 'unavailable' | null>(null);
  const cancelWait = useRef<(() => void) | null>(null);
  // What is being asked about can change during the wait, so a late fix needs the newest `onPick`.
  const latestPick = useRef(onPick);
  useEffect(() => {
    latestPick.current = onPick;
  }, [onPick]);
  useEffect(() => () => cancelWait.current?.(), []);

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

  /** Ends the wait for a location, so a late one never applies itself. */
  function stopWaiting() {
    cancelWait.current?.();
    cancelWait.current = null;
    setHere(null);
  }

  function pick(spot: Spot) {
    stopWaiting();
    latestPick.current(spot);
  }

  async function runSearch() {
    const query = text.trim();
    if (!query) return;
    stopWaiting();
    Keyboard.dismiss();
    setSearch({ state: 'busy' });
    try {
      setSearch({ state: 'done', results: await geocoder.search(query) });
    } catch {
      setSearch({ state: 'failed' });
    }
  }

  async function hereNow() {
    stopWaiting();
    let over = false;
    let unsubscribe: (() => void) | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    cancelWait.current = () => {
      over = true;
      unsubscribe?.();
      clearTimeout(timer);
    };
    setHere('waiting');

    const wasUsable = location.usable();
    if (!wasUsable) {
      await location.request().catch(() => undefined);
      if (over) return;
    }
    const giveUp = () => {
      stopWaiting();
      setHere(blockedBy(location.getSnapshot()) ? 'blocked' : 'unavailable');
    };
    if (blockedBy(location.getSnapshot())) return giveUp();

    const applyFix = () => {
      const fix = location.currentFix();
      if (!fix) return false;
      pick({
        at: { latitude: fix.latitude, longitude: fix.longitude },
        source: 'currentLocation',
        accuracy: fix.accuracy,
        name: null,
      });
      return true;
    };
    if (applyFix()) return;
    unsubscribe = location.onFix(() => void applyFix());
    timer = setTimeout(giveUp, tuning.hereWait);
    // If it can't start, the wait runs out and says so.
    if (!wasUsable) void location.start().catch(() => undefined);
  }

  if (pinning) {
    return (
      <PinMap
        start={start ?? hint?.coordinate ?? location.currentFix()}
        onClose={() => setPinning(false)}
        onPick={(at) => pick({ at, source: 'userPicked', accuracy: null, name: null })}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <TopBar
        title={title}
        onClose={() => {
          stopWaiting();
          onClose();
        }}
      />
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
                pick({ at: hint.coordinate, source: 'userPicked', accuracy: null, name: hintName })
              }
            />
          </View>
        )}
        <Button
          icon="here"
          label={here === 'waiting' ? strings.map.findingTitle : strings.where.hereNow}
          busy={here === 'waiting'}
          onPress={() => void hereNow()}
        />
        {here === 'unavailable' && <T dim variant="small">{strings.where.hereUnavailable}</T>}
        {/* Goes away by itself once the setting is changed. */}
        {here === 'blocked' && blocked && (
          <View style={{ gap: space.s }}>
            <T>{blocked === 'off' ? strings.map.deniedTitle : strings.map.approximateTitle}</T>
            {blocked === 'approximate' && <T dim variant="small">{strings.map.approximateBody}</T>}
            <Button label={strings.common.openSettings} onPress={openPhoneSettings} />
          </View>
        )}
        <Button
          icon="place"
          label={strings.where.dropPin}
          onPress={() => {
            stopWaiting();
            setPinning(true);
          }}
        />
        <Input
          value={text}
          onChangeText={(next) => {
            stopWaiting();
            setText(next);
          }}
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
                pick({
                  at: { latitude: r.latitude, longitude: r.longitude },
                  source: 'userPicked',
                  accuracy: null,
                  name: r.label,
                })
              }
            />
          ))}
        {onSkip && (
          <Button
            kind="plain"
            label={skipLabel ?? strings.where.skip}
            onPress={() => {
              stopWaiting();
              onSkip();
            }}
          />
        )}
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
