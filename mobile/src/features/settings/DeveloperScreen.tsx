import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { offset, validCoordinate } from '@/core/geo';
import type { Coordinate } from '@/core/types';
import { useGate, useLocationState } from '@/features/hooks';
import { clock, save, scan, settings } from '@/services/app';
import { location } from '@/services/native/location';
import { strings } from '@/strings';
import { Button, Card, inputStyle, Screen, space, T, useTheme } from '@/ui';

const s = strings.developer;

/** Fakes the location so every distance can be tried from a desk. Development builds only. */
export function DeveloperScreen() {
  const { fake } = useLocationState();
  const { places, fix, status } = useGate();
  const [latitude, setLatitude] = useState(String(fake?.latitude ?? ''));
  const [longitude, setLongitude] = useState(String(fake?.longitude ?? ''));
  const [accuracy, setAccuracy] = useState(String(fake?.accuracy ?? 10));
  const parsed = validCoordinate(parse(latitude), parse(longitude));
  const metres = parse(accuracy);

  function goTo(at: Coordinate) {
    setLatitude(at.latitude.toFixed(6));
    setLongitude(at.longitude.toFixed(6));
    location.setFake({ ...at, accuracy: Number.isFinite(metres) ? metres : 10 });
  }

  return (
    <Screen>
      <Card>
        <T variant="heading">{s.fake}</T>
        <Field label={s.latitude} value={latitude} onChange={setLatitude} />
        <Field label={s.longitude} value={longitude} onChange={setLongitude} />
        <Field label={s.accuracy} value={accuracy} onChange={setAccuracy} />
        <Button kind="primary" label={s.apply} disabled={!parsed || !(metres > 0)} onPress={() => parsed && goTo(parsed)} />
        {fix && (
          <Button
            label={s.useCurrent}
            onPress={() => {
              setLatitude(fix.latitude.toFixed(6));
              setLongitude(fix.longitude.toFixed(6));
            }}
          />
        )}
        {fake && <Button label={s.stop} onPress={() => location.setFake(null)} />}
      </Card>
      <Card>
        <T variant="heading">{s.lock}</T>
        <T dim>
          {status}
          {fix ? ` · ±${Math.round(fix.accuracy)} m · ${fix.latitude.toFixed(5)}, ${fix.longitude.toFixed(5)}` : ''}
        </T>
      </Card>
      <Card>
        <T variant="heading">{s.distances}</T>
        {places.map((p) => (
          <View key={p.id} style={{ gap: space.s }}>
            <T>
              {p.open ? '🔓' : '🔒'} {p.name ?? strings.common.unnamedPlace} ·{' '}
              {p.distance === null ? '?' : `${p.distance.toFixed(1)} m`}
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              <Button label={s.goTo} onPress={() => goTo(p.coordinate)} />
              <Button label={s.goNear} onPress={() => goTo(offset(p.coordinate, 15, 45))} />
              <Button label={s.goFar} onPress={() => goTo(offset(p.coordinate, 500, 45))} />
            </View>
          </View>
        ))}
      </Card>
      <Button
        label={s.seed}
        disabled={!parsed}
        onPress={() =>
          parsed &&
          void save({
            kind: 'note', capturedAt: clock.now() - 400 * 86_400_000, at: parsed,
            locationSource: 'userPicked', note: 'A test note.',
          })
        }
      />
      <Button
        label={s.rescan}
        onPress={() => {
          settings.set('lastScanAt', null);
          scan();
        }}
      />
      <Button label={s.resetOffer} onPress={() => settings.set('arrivalOffered', false)} />
    </Screen>
  );
}

const parse = (text: string) => (text.trim() === '' ? NaN : Number(text.replace(',', '.')));

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const theme = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <T variant="small" dim>{label}</T>
      <TextInput
        style={inputStyle(theme)}
        value={value}
        onChangeText={onChange}
        keyboardType="numbers-and-punctuation"
        accessibilityLabel={label}
      />
    </View>
  );
}
