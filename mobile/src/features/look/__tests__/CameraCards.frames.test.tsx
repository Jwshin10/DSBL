import { render } from '@testing-library/react-native';

import type { Matrix } from '@/core/aim';
import type { OpenMemory } from '@/services/unlockGate';

import { CameraCards } from '../CameraCards';

/** What every animated style came to, in one frame. */
let mockStyles: { opacity?: number; transform?: object[] }[] = [];

// Runs everything once, as one frame on the UI thread would.
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useState } = jest.requireActual<typeof import('react')>('react');
  const box = (first: unknown) => {
    let value = first;
    return { get: () => value, set: (next: unknown) => void (value = next) };
  };
  return {
    __esModule: true,
    default: { View },
    Easing: {},
    useAnimatedReaction: () => undefined,
    useAnimatedStyle: (worklet: () => object) => {
      const style = worklet();
      mockStyles.push(style);
      return {};
    },
    useReducedMotion: () => true,
    useDerivedValue: (worklet: () => unknown) => box(worklet()),
    useFrameCallback: (worklet: (info: object) => void) => worklet({ timeSincePreviousFrame: 16 }),
    useSharedValue: (first: unknown) => useState(() => box(first))[0],
    withTiming: (to: number) => to,
  };
});
jest.mock('expo-camera', () => ({ CameraView: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/features/hooks', () => ({ useFriends: () => ({ accountID: null, overview: null }) }));
jest.mock('@/features/friends/looks', () => ({ looksOf: () => null }));
jest.mock('@/services/app', () => ({ cardSpots: { get: () => new Map(), keep: () => undefined } }));
/** Held upright, facing north. */
const mockUpright: Matrix = [0, 0, -1, -1, 0, 0, 0, 1, 0];
let mockFacing = 0;
jest.mock('../useCardFrame', () => ({
  useCardFrame: (_: boolean, onMatrix: (m: Matrix) => void) => {
    onMatrix(mockUpright);
    return { reliable: false, declination: 0, facing: mockFacing };
  },
}));
jest.mock('../Character', () => ({ CHARACTER_WIDTH: 92, Character: () => null }));
jest.mock('../CardFace', () => ({ CARD: { width: 156, height: 208 }, CardFace: () => null, LockedOrb: () => null }));
jest.mock('@/ui', () => ({
  darkTheme: {}, space: {}, Icon: () => null, PixelDisc: () => null, PixelFrame: () => null, T: () => null,
}));
jest.mock('@/ui/pixel/PixelBody', () => ({ BODY: { width: 72, height: 81 }, CELL: 3, FACE_ROW: 8 }));
jest.mock('@/ui/pixel/PixelOrb', () => ({ AVATAR_CELL: 4 }));
jest.mock('@/ui/Glow', () => ({ Glow: () => null }));

const memories: OpenMemory[] = [{
  id: 'm', placeID: 'p', kind: 'note', capturedAt: 0, timeZoneID: 'UTC', heading: null,
  note: 'hello', mediaUri: null, thumbnailUri: null, from: null, doodle: null,
}];
const nothing = () => undefined;

async function frame(facing: number) {
  mockFacing = facing;
  mockStyles = [];
  await render(
    <CameraCards memories={memories} near={[]} revealed={new Set()} paused={false} onReveal={nothing} onOpen={nothing} />,
  );
}

test('a card in view leaves its light at the edge alone', async () => {
  await frame(0);
  // The light is out, and nothing about where it would be is sent to the screen.
  expect(mockStyles).toContainEqual({ opacity: 0 });
});

test('a card out of view lights the edge', async () => {
  await frame(120);
  const lit = mockStyles.filter((s) => (s.opacity ?? 0) > 0.2 && (s.opacity ?? 0) < 0.7);
  expect(lit).toHaveLength(1);
  expect(lit[0]!.transform).toHaveLength(2);
});

test('a card behind hands over the same style each frame, so nothing is sent', async () => {
  const behind = () => mockStyles.find((s) => JSON.stringify(s.transform?.[0]) === '{"translateX":-9999}')!;
  await frame(180);
  const first = behind();
  await frame(180);
  expect(first.opacity).toBe(0);
  expect(behind().transform).toBe(first.transform);
});
