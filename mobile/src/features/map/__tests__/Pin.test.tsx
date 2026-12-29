import { render, screen } from '@testing-library/react-native';
import type { SharedValue } from 'react-native-reanimated';

import type { MapFrame } from '@/core/mapFrame';
import type { PlaceView } from '@/services/unlockGate';
import { strings } from '@/strings';
import { formatDistance } from '@/ui/format';

import { MapIcons } from '../MapIcons';
import { Pin } from '../Pin';

jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    useAnimatedStyle: (style: () => object) => style(),
  };
});

const fixed = <T,>(value: T) => ({ get: () => value }) as SharedValue<T>;
const state = { frame: fixed<MapFrame | null>(null), shown: fixed(1) };
const select = () => {};

const place = (changes: Partial<PlaceView> = {}): PlaceView => ({
  id: 'a', name: 'Pier', coordinate: { latitude: 40.8, longitude: -73.97 }, memoryCount: 1, seal: null,
  open: false, near: false, distance: null, friend: { id: 'f', username: 'sam' }, fetched: null, ...changes,
});
const pin = (of: PlaceView) => (
  <MapIcons state={state}>
    <Pin place={of} selected={false} onPress={select} />
  </MapIcons>
);
const said = (metres: number | null, friend = 'sam') =>
  strings.map.pin('Pier', 1, false, metres === null ? null : formatDistance(metres), friend);

test('VoiceOver hears the distance and the friend as they are now', async () => {
  const view = await render(pin(place()));
  expect(screen.getByLabelText(said(null))).toBeTruthy();

  await view.rerender(pin(place({ distance: 420 })));
  expect(screen.getByLabelText(said(420))).toBeTruthy();

  await view.rerender(pin(place({ distance: 180 })));
  expect(screen.getByLabelText(said(180))).toBeTruthy();

  await view.rerender(pin(place({ distance: 180, friend: { id: 'f', username: 'samira' } })));
  expect(screen.getByLabelText(said(180, 'samira'))).toBeTruthy();
});
