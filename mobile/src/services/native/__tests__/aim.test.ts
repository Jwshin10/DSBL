import * as math from '@/core/aim';

import { trueHeading, watchAim, type AimReading } from '../aim';

let mockMotion: ((event: { rotation: math.Rotation }) => void) | null = null;
let mockCompass: ((heading: { trueHeading: number; magHeading: number; accuracy: number }) => void) | null = null;
const mockRemoveHeading = jest.fn();
jest.mock('expo-sensors', () => ({
  DeviceMotion: {
    setUpdateInterval: jest.fn(),
    addListener: (listener: (event: { rotation: math.Rotation }) => void) => {
      mockMotion = listener;
      return { remove: () => (mockMotion = null) };
    },
  },
}));
jest.mock('expo-location', () => ({
  watchHeadingAsync: async (listener: typeof mockCompass) => {
    mockCompass = listener;
    return { remove: mockRemoveHeading };
  },
}));

const upright = (alpha: number) => ({ alpha, beta: Math.PI / 2, gamma: 0 });

test('the matrix is worked out only when asked for, and once per reading', async () => {
  const made = jest.spyOn(math, 'rotationMatrix');
  let last: AimReading | null = null;
  const stop = watchAim((reading) => (last = reading));
  mockCompass!({ trueHeading: 100, magHeading: 90, accuracy: 3 });
  for (let i = 0; i < 30; i++) mockMotion!({ rotation: upright(i / 10) });
  expect(made).not.toHaveBeenCalled();

  // Upright with no yaw faces west, yaw turns anticlockwise, and true north is 10° off.
  expect(trueHeading(last)).toBeCloseTo(270 - (2.9 * 180) / Math.PI + 10, 6);
  trueHeading(last);
  expect(made).toHaveBeenCalledTimes(1);
  made.mockRestore();
  expect(last!.matrix).toEqual(math.rotationMatrix(upright(2.9)));
  stop();
});

test('stopping removes both sensors', async () => {
  const stop = watchAim(() => undefined);
  await Promise.resolve();
  stop();
  expect(mockMotion).toBeNull();
  expect(mockRemoveHeading).toHaveBeenCalled();
});
