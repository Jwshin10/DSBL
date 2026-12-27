import { act, renderHook } from '@testing-library/react-native';

import { rotationMatrix } from '@/core/aim';
import { tuning } from '@/core/tuning';
import type { AimReading } from '@/services/native/aim';

import { useCardFrame } from '../useCardFrame';

let mockListener: ((reading: AimReading) => void) | null = null;
jest.mock('@/services/native/aim', () => ({
  watchAim: (listener: (reading: AimReading) => void) => {
    mockListener = listener;
    return () => (mockListener = null);
  },
}));

const RAD = Math.PI / 180;
const read = (heading: number, reliable: boolean) =>
  act(async () => mockListener!({
    matrix: rotationMatrix({ alpha: (270 - heading) * RAD, beta: 90 * RAD, gamma: 0 }),
    declination: reliable ? 10 : null,
    reliable,
  }));
const nothing = () => undefined;
const setup = () => renderHook(({ paused }: { paused: boolean }) => useCardFrame(paused, nothing), { initialProps: { paused: false } });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('stays put when the compass gets worse or a memory is opened and closed', async () => {
  const { result, rerender } = await setup();
  await read(80, true);
  const first = result.current;
  expect(first).toMatchObject({ reliable: true, declination: 10 });
  expect(first!.facing).toBeCloseTo(90, 6);
  await read(200, false);
  await rerender({ paused: true });
  expect(mockListener).toBeNull();
  await rerender({ paused: false });
  await read(300, true);
  expect(result.current).toBe(first);
});

test('waits for the compass, then goes without it until it is good', async () => {
  const { result } = await setup();
  await read(80, false);
  expect(result.current).toBeNull();
  jest.advanceTimersByTime(tuning.compassWait);
  await read(80, false);
  expect(result.current).toMatchObject({ reliable: false, declination: 0 });
  await read(120, true);
  expect(result.current).toMatchObject({ reliable: true });
});
