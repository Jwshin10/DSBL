import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { pointsPerMetre, project, type MapFrame } from '@/core/mapFrame';

import { At, MapIcons } from '../MapIcons';

jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    useAnimatedStyle: (style: () => object) => style(),
  };
});

const home = { latitude: 40.8, longitude: -73.97 };
const there = { latitude: 40.8, longitude: -73.969 };
const fixed = <T,>(value: T) => ({ get: () => value }) as SharedValue<T>;

type Style = { translateX?: number; scale?: number };
async function drawnAt(perMetre: number, least?: number) {
  const scale = perMetre / pointsPerMetre({ ...project(home), scale: 1, left: 0, top: 0 }, home.latitude);
  const frame: MapFrame = { ...project(home), scale, left: 200, top: 380 };
  const view = await render(
    <MapIcons state={{ frame: fixed<MapFrame | null>(frame), shown: fixed(1) }}>
      <At coordinate={there} size={40} least={least} label="pin"><Text>pin</Text></At>
    </MapIcons>,
  );
  const { transform } = StyleSheet.flatten(screen.getByLabelText('pin').props.style);
  await view.unmount();
  const [x, , size] = transform as Style[];
  return { middle: x!.translateX! + 20, scale: size!.scale, expected: 200 + (0.001 / 360) * scale };
}

test('an icon keeps its middle on its spot at every zoom', async () => {
  for (const perMetre of [0.02, 0.5, 1, 4]) {
    const { middle, expected } = await drawnAt(perMetre, 0.28);
    expect(middle).toBeCloseTo(expected, 3);
  }
});

test('icons shrink when the map is zoomed out, and rings are left alone', async () => {
  expect((await drawnAt(3, 0.28)).scale).toBe(1);
  expect((await drawnAt(0.6, 0.28)).scale).toBeCloseTo(0.6, 6);
  expect((await drawnAt(0.016, 0.28)).scale).toBeLessThan(0.32);
  expect((await drawnAt(0.016)).scale).toBe(1);
});
