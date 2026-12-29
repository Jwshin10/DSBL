import { act, renderHook } from '@testing-library/react-native';
import type MapView from 'react-native-maps';

import { useLiveMap } from '../useLiveMap';

jest.mock('react-native-reanimated', () => {
  const { useState } = jest.requireActual<typeof import('react')>('react');
  return {
    useEvent: () => () => {},
    withTiming: (to: number) => to,
    useSharedValue: (first: unknown) =>
      useState(() => {
        let value = first;
        return { get: () => value, set: (next: unknown) => void (value = next) };
      })[0],
  };
});

// 400 points across 0.04 degrees, without carrying anything across the 180° meridian.
const mapAt = (middle: number) =>
  ({
    pointForCoordinate: async ({ longitude }: { longitude: number }) => ({
      x: 200 + (longitude - middle) * 10_000,
      y: 400,
    }),
  }) as unknown as MapView;

test.each([-73.97, 179.995, -179.995, 180, -180])('measures the zoom with the map at %p', async (longitude) => {
  const { result, unmount } = await renderHook(() => useLiveMap());
  result.current.map.current = mapAt(longitude);
  await act(async () => {
    result.current.events.onRegionChangeComplete({ latitude: -17, longitude, latitudeDelta: 0.04, longitudeDelta: 0.04 });
  });
  expect(result.current.state.frame.get()?.scale).toBeCloseTo(10_000 * 360, 0);
  expect(result.current.state.shown.get()).toBe(1);
  await unmount();
});
