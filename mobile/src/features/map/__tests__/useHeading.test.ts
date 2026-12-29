import { act, renderHook } from '@testing-library/react-native';

import type { HeadingReading } from '@/services/native/aim';

import { useHeading } from '../useHeading';

let mockListener: ((reading: HeadingReading | null) => void) | null = null;
jest.mock('@/services/native/aim', () => ({
  watchHeading: (listener: (reading: HeadingReading | null) => void) => {
    mockListener = listener;
    return () => (mockListener = null);
  },
}));
jest.mock('react-native-reanimated', () => {
  const { useState } = jest.requireActual<typeof import('react')>('react');
  return {
    Easing: { linear: null },
    withTiming: (to: number) => to,
    useSharedValue: (first: number) =>
      useState(() => {
        let value = first;
        return { get: () => value, set: (next: number) => void (value = next) };
      })[0],
  };
});

const read = (reading: HeadingReading | null) => act(async () => mockListener!(reading));

test('turns the short way through north, in both directions', async () => {
  const { result } = await renderHook(() => useHeading(true));
  await read({ heading: 350, within: 20 });
  expect(result.current.turn.get()).toBe(350);
  await read({ heading: 10, within: 20 });
  expect(result.current.turn.get()).toBe(370);
  await read({ heading: 340, within: 20 });
  expect(result.current.turn.get()).toBe(340);
});

test('shows nothing until the compass knows, and says how sure it is', async () => {
  const { result } = await renderHook(() => useHeading(true));
  expect(result.current.shown.get()).toBe(0);
  await read({ heading: 90, within: 35 });
  expect(result.current.shown.get()).toBe(1);
  expect(result.current.within.get()).toBe(35);
  await read(null);
  expect(result.current.shown.get()).toBe(0);
});

test('stops the compass while the map is out of sight', async () => {
  const { result, rerender } = await renderHook(({ on }: { on: boolean }) => useHeading(on), { initialProps: { on: true } });
  await read({ heading: 90, within: 20 });
  await rerender({ on: false });
  expect(mockListener).toBeNull();
  expect(result.current.shown.get()).toBe(0);
});

test('animates only what changed since the last reading', async () => {
  const { result } = await renderHook(() => useHeading(true));
  const shown = jest.spyOn(result.current.shown, 'set');
  const within = jest.spyOn(result.current.within, 'set');
  await read({ heading: 90, within: 35 });
  await read({ heading: 95, within: 35 });
  expect(shown).toHaveBeenCalledTimes(1);
  expect(within).toHaveBeenCalledTimes(1);
  expect(result.current.turn.get()).toBe(95);
  await read(null);
  await read({ heading: 95, within: 35 });
  expect(shown).toHaveBeenCalledTimes(3);
  expect(within).toHaveBeenCalledTimes(1);
});
