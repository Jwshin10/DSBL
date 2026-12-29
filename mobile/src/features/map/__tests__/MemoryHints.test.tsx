import { act, render } from '@testing-library/react-native';
import type MapView from 'react-native-maps';

import { createSignal } from '@/services/signal';
import type { PlaceView } from '@/services/unlockGate';

import { MemoryHints } from '../MemoryHints';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 50, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const animation = { duration: () => undefined };
  return {
    __esModule: true,
    default: { View },
    FadeIn: animation,
    FadeOut: animation,
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (to: number) => to,
  };
});

const place = (id: string, longitude: number, distance: number) =>
  ({ id, distance, coordinate: { latitude: 40.8, longitude } }) as PlaceView;

function fakeMap() {
  let camera = { center: { latitude: 40.8, longitude: -73.97 }, heading: 0, altitude: 500 };
  const map = {
    getCamera: jest.fn(async () => camera),
    pointForCoordinate: jest.fn(async () => ({ x: -100, y: 200 })),
  };
  return {
    ...map,
    ref: { current: map as unknown as MapView },
    pan: () => void (camera = { ...camera, center: { latitude: 40.81, longitude: -73.97 } }),
  };
}

test('asks the map again only when it, or the places, have moved', async () => {
  const map = fakeMap();
  const moved = createSignal();
  const view = await render(<MemoryHints map={map.ref} moved={moved} places={[place('a', -73.96, 800)]} />);
  expect(map.pointForCoordinate).toHaveBeenCalledTimes(1);

  // A new fix: the same place, another distance.
  await view.rerender(<MemoryHints map={map.ref} moved={moved} places={[place('a', -73.96, 790)]} />);
  expect(map.pointForCoordinate).toHaveBeenCalledTimes(1);

  await act(async () => moved.emit());
  expect(map.pointForCoordinate).toHaveBeenCalledTimes(2);

  // Moved without saying so.
  map.pan();
  await view.rerender(<MemoryHints map={map.ref} moved={moved} places={[place('a', -73.96, 780)]} />);
  expect(map.pointForCoordinate).toHaveBeenCalledTimes(3);

  await view.rerender(<MemoryHints map={map.ref} moved={moved} places={[place('b', -73.95, 700)]} />);
  expect(map.pointForCoordinate).toHaveBeenCalledTimes(4);
});

test('a fix landing while a moved map is being asked does not lose the move', async () => {
  const map = fakeMap();
  const moved = createSignal();
  const places = () => [place('a', -73.96, 800)];
  const view = await render(<MemoryHints map={map.ref} moved={moved} places={places()} />);
  // The answer to the move is held back until the next fix has overtaken it.
  let answer = () => {};
  const camera = await map.getCamera();
  map.getCamera.mockImplementationOnce(() => new Promise((resolve) => (answer = () => resolve(camera))));
  await act(async () => moved.emit());
  await view.rerender(<MemoryHints map={map.ref} moved={moved} places={places()} />);
  await act(async () => answer());
  expect(map.pointForCoordinate).toHaveBeenCalledTimes(2);
});

test('tries again if the map was not ready', async () => {
  const map = fakeMap();
  map.pointForCoordinate.mockRejectedValueOnce(new Error('not ready'));
  const moved = createSignal();
  const places = () => [place('a', -73.96, 800)];
  const view = await render(<MemoryHints map={map.ref} moved={moved} places={places()} />);
  await view.rerender(<MemoryHints map={map.ref} moved={moved} places={places()} />);
  expect(map.pointForCoordinate).toHaveBeenCalledTimes(2);
});
