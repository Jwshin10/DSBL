import { fireEvent, render, screen } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';

import { Gallery } from '../Gallery';
import { Viewer } from '../Viewer';

let mockBlocks = 0;
jest.mock('@/services/native/appSwitcher', () => ({
  blockCapture: () => {
    mockBlocks += 1;
    return () => void (mockBlocks -= 1);
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@/ui', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { captionBacking: {}, darkTheme: {}, PixelFrame: () => null, RoundButton: () => null, space: {}, T: Text };
});
jest.mock('../MemoryActions', () => ({ MemoryActions: () => null }));
jest.mock('../MemoryPage', () => ({ MemoryPage: () => null }));

const WIDTH = 750;
const mine = { id: 'a', capturedAt: 0, from: null } as OpenMemory;
const theirs = { id: 'b', capturedAt: 1, from: { id: 's', username: 'sam' } } as OpenMemory;

const scrollTo = (x: number) =>
  fireEvent.scroll(screen.container.queryAll((el) => el.type === 'RCTScrollView')[0]!, {
    nativeEvent: {
      contentOffset: { x, y: 0 },
      contentSize: { width: WIDTH * 3, height: 1334 },
      layoutMeasurement: { width: WIDTH, height: 1334 },
    },
  });

test('the gallery blocks capture while any part of a friend’s page is on screen', async () => {
  const another = { ...mine, id: 'c', capturedAt: 2 };
  const view = await render(<Gallery memories={[mine, theirs, another]} />);
  expect(mockBlocks).toBe(0);
  await scrollTo(20);
  expect(mockBlocks).toBe(1);
  await scrollTo(WIDTH);
  expect(mockBlocks).toBe(1);
  await scrollTo(WIDTH * 2 - 20);
  expect(mockBlocks).toBe(1);
  await scrollTo(WIDTH * 2);
  expect(mockBlocks).toBe(0);
  await scrollTo(WIDTH);
  await view.unmount();
  expect(mockBlocks).toBe(0);
});

test('a memory brought forward blocks capture only if a friend shared it', async () => {
  const own = await render(<Viewer memory={mine} onClose={() => undefined} />);
  expect(mockBlocks).toBe(0);
  await own.unmount();
  const friends = await render(<Viewer memory={theirs} onClose={() => undefined} />);
  expect(mockBlocks).toBe(1);
  await friends.unmount();
  expect(mockBlocks).toBe(0);
});
