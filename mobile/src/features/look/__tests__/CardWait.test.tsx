import { act, render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { avatarOf } from '@/core/avatar';
import type { OpenMemory } from '@/services/unlockGate';

import { CardFace } from '../CardFace';
import { LANDING_MS } from '../jump';

let mockStill = false;
const mockDelay = jest.fn();
const mockLines = jest.fn();
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: {},
    ZoomIn: { delay: (ms: number) => (mockDelay(ms), { duration: () => undefined }) },
    useReducedMotion: () => mockStill,
  };
});
jest.mock('expo-haptics', () => ({}));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@/ui', () => ({ darkTheme: {}, paperTheme: {}, space: {}, Icon: () => null, PixelFrame: () => null, T: ({ numberOfLines }: { numberOfLines?: number }) => {
  mockLines(numberOfLines);
  return null;
} }));
jest.mock('@/ui/pixel/PixelOrb', () => ({ ORB_LIGHT: 100 }));

const own: OpenMemory = {
  id: 'm', placeID: 'p', kind: 'note', capturedAt: 0, timeZoneID: 'UTC', heading: null,
  note: 'hello', mediaUri: null, thumbnailUri: null, from: null, doodle: null,
};
const theirs: OpenMemory = { ...own, from: { id: 's', username: 'sam' } };
const avatar = avatarOf({ id: 'a' });
const nothing = () => undefined;
const card = (memory: OpenMemory) => (
  <CardFace memory={memory} owner="sam" avatar={avatar} revealed onReveal={nothing} onOpen={nothing} />
);
const button = () => screen.queryByRole('button', { includeHiddenElements: false });

beforeEach(() => {
  jest.useFakeTimers();
  mockStill = false;
  mockDelay.mockClear();
});
afterEach(() => jest.useRealTimers());

test('a friend’s card waits for them to land, and can’t be tapped until then', async () => {
  await render(card(theirs));
  expect(mockDelay).toHaveBeenLastCalledWith(LANDING_MS);
  expect(button()).toBeNull();
  await act(() => jest.advanceTimersByTime(LANDING_MS));
  expect(button()).toBeTruthy();
});

test.each([['your own', own, false], ['with Reduce Motion on', theirs, true]])(
  'a card opens at once: %s',
  async (_, memory, still) => {
    mockStill = still;
    await render(card(memory));
    expect(mockDelay).toHaveBeenLastCalledWith(0);
    expect(button()).toBeTruthy();
  },
);

test.each([[1, 7], [1.4, 5], [3, 5]])('at %s times the text size a note on a card shows %s lines', async (fontScale, lines) => {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
  await render(card(own));
  expect(mockLines).toHaveBeenLastCalledWith(lines);
});
