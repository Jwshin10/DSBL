import { render, screen } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';

import { CameraCards, type NearPlace } from '../CameraCards';

// Reanimated's own mock needs its native part. Nothing here depends on the movement.
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const shared = { get: () => null, set: () => undefined };
  return {
    __esModule: true,
    default: { View },
    Easing: {},
    useAnimatedReaction: () => undefined,
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => false,
    useDerivedValue: () => shared,
    useFrameCallback: () => undefined,
    useSharedValue: () => shared,
    withTiming: () => 0,
  };
});
jest.mock('expo-camera', () => ({ CameraView: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
let mockPeople = { accountID: null, overview: null as null | { username: string } };
jest.mock('@/features/hooks', () => ({ useFriends: () => mockPeople }));
jest.mock('@/features/friends/looks', () => ({ looksOf: (_: unknown, id: string | null) => (id ? {} : null) }));
jest.mock('@/services/app', () => ({ cardSpots: { get: () => new Map(), keep: () => undefined } }));
const mockFrame = { reliable: true, declination: 0, facing: 0 };
jest.mock('../useCardFrame', () => ({ useCardFrame: () => mockFrame }));
const mockDrawn = jest.fn();
const mockBlocking = jest.fn();
jest.mock('../useCaptureBlock', () => ({ useCaptureBlock: (on: boolean) => mockBlocking(on) }));
jest.mock('../Character', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { CHARACTER_WIDTH: 92, Character: ({ name }: { name: string }) => <Text>{`${name} stands`}</Text> };
});
jest.mock('../CardFace', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CARD: { width: 156, height: 208 },
    CardFace: ({ owner, revealed }: { owner: string; revealed: boolean }) => {
      mockDrawn();
      return <Text>{`${owner} ${revealed ? 'card' : 'orb'}`}</Text>;
    },
    LockedOrb: ({ togo }: { togo: string }) => <Text>{togo}</Text>,
  };
});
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
const near = (togo: string): NearPlace[] => [{ id: 'q', owner: null, heading: 90, togo, light: 0.5 }];
const nothing = () => undefined;
const none = new Set<string>();
const cards = (places: NearPlace[], revealed: ReadonlySet<string> = none) => (
  <CameraCards memories={memories} near={places} revealed={revealed} paused={false} onReveal={nothing} onOpen={nothing} />
);

test('a step towards a locked place redraws its orb, not the open cards', async () => {
  const { rerender } = await render(cards(near('40 m')));
  expect(screen.getByText('40 m')).toBeTruthy();
  mockDrawn.mockClear();

  await rerender(cards(near('30 m')));
  expect(screen.getByText('30 m')).toBeTruthy();
  expect(mockDrawn).not.toHaveBeenCalled();

  // What the cards show still arrives.
  await rerender(cards(near('30 m'), new Set(['m'])));
  expect(screen.getByText(/card$/)).toBeTruthy();
  mockPeople = { accountID: null, overview: { username: 'sam' } };
  await rerender(cards(near('20 m'), new Set(['m'])));
  expect(screen.getByText('sam card')).toBeTruthy();
});

test('a friend appears only beside what has been opened, and nobody else does', async () => {
  const sam = { id: 's', username: 'sam' };
  const theirs = (id: string): OpenMemory => ({ ...memories[0]!, id, placeID: id, from: sam });
  const view = (revealed: ReadonlySet<string>) => (
    <CameraCards
      memories={[...memories, theirs('a'), theirs('b')]}
      near={[]} revealed={revealed} paused={false} onReveal={nothing} onOpen={nothing}
    />
  );
  const { rerender } = await render(view(none));
  expect(screen.queryByText(/ stands$/)).toBeNull();

  await rerender(view(new Set(['m', 'a'])));
  expect(screen.getAllByText(/ stands$/)).toHaveLength(1);
  expect(screen.getByText('sam stands')).toBeTruthy();
});

test('capture is blocked only while a friend’s card is open and in view', async () => {
  const theirs: OpenMemory = { ...memories[0]!, id: 'a', from: { id: 's', username: 'sam' } };
  const view = (revealed: ReadonlySet<string>, paused = false) => (
    <CameraCards
      memories={[...memories, theirs]} near={[]} revealed={revealed} paused={paused} onReveal={nothing} onOpen={nothing}
    />
  );
  const { rerender } = await render(view(new Set(['m'])));
  expect(mockBlocking).toHaveBeenLastCalledWith(false);
  await rerender(view(new Set(['m', 'a'])));
  expect(mockBlocking).toHaveBeenLastCalledWith(true);
  await rerender(view(new Set(['m', 'a']), true));
  expect(mockBlocking).toHaveBeenLastCalledWith(false);
});
