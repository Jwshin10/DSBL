import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { project, type MapFrame } from '@/core/mapFrame';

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

async function drawnAt(scale: number) {
  const frame: MapFrame = { ...project(home), scale, left: 200, top: 380 };
  const view = await render(
    <MapIcons state={{ frame: fixed<MapFrame | null>(frame), shown: fixed(1) }}>
      <At coordinate={there} size={40} label="pin"><Text>pin</Text></At>
    </MapIcons>,
  );
  const style = StyleSheet.flatten(screen.getByLabelText('pin').props.style);
  await view.unmount();
  return style;
}

test('zooming moves an icon and never resizes it', async () => {
  const far = await drawnAt(2e7);
  const near = await drawnAt(1e8);
  for (const style of [far, near]) {
    expect(style).toMatchObject({ width: 40, height: 40, opacity: 1 });
    expect(style.transform).toEqual([{ translateX: expect.any(Number) }, { translateY: expect.any(Number) }]);
  }
  const x = (style: typeof far) => (style.transform as { translateX: number }[])[0]!.translateX;
  // Its middle, not its corner, is on the spot.
  expect(x(far)).toBeCloseTo(200 + (0.001 / 360) * 2e7 - 20, 3);
  expect(x(near)).toBeCloseTo(200 + (0.001 / 360) * 1e8 - 20, 3);
});
