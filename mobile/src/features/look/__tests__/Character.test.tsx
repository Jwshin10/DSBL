import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { avatarOf } from '@/core/avatar';

import { Character } from '../Character';

let mockStill = false;
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: {},
    useAnimatedReaction: () => undefined,
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => mockStill,
    useSharedValue: (value: number) => ({ get: () => value, set: () => undefined }),
    withDelay: () => 0,
    withRepeat: () => 0,
    withSequence: () => 0,
    withTiming: () => 0,
  };
});
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('@/ui', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Avatar: () => null, darkTheme: {}, space: { xs: 4, s: 8 }, PixelFrame: () => null, T: Text };
});
jest.mock('@/ui/pixel/PixelBody', () => ({ BODY: { width: 48, height: 62 }, BODY_POSES: ['rest'], PixelBody: () => null }));

const inView = { get: () => true } as never;
const character = (onOpen: (() => void) | null) => (
  <Character name="sam" avatar={avatarOf({ id: 'a' })} inView={inView} onOpen={onOpen} />
);
const tap = () => fireEvent.press(screen.getByRole('button', { name: 'sam, waving' }));

beforeEach(() => {
  jest.useFakeTimers();
  mockStill = false;
});
afterEach(() => jest.useRealTimers());

test('a tap opens the memory after the hop, once', async () => {
  const open = jest.fn();
  await render(character(open));
  await tap();
  await tap();
  expect(open).not.toHaveBeenCalled();
  await act(() => jest.runAllTimers());
  expect(open).toHaveBeenCalledTimes(1);
});

test('with Reduce Motion on it opens at once', async () => {
  mockStill = true;
  const open = jest.fn();
  await render(character(open));
  await tap();
  expect(open).toHaveBeenCalledTimes(1);
});

test('while the memory is still an orb, a tap opens nothing', async () => {
  await render(character(null));
  await tap();
  await act(() => jest.runAllTimers());
  expect(screen.queryByHintText('Opens what they left')).toBeNull();
});
