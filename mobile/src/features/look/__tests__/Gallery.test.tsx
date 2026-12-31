import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';

import { Gallery } from '../Gallery';

/** Pages that hold their photo or video at the moment. */
const mockMounted = new Set<string>();

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@/ui', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { captionBacking: {}, darkTheme: {}, PixelFrame: () => null, space: {}, T: Text };
});
jest.mock('../MemoryActions', () => ({ MemoryActions: () => null }));
jest.mock('../MemoryPage', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    MemoryPage: ({ memory }: { memory: OpenMemory }) => {
      useEffect(() => {
        mockMounted.add(memory.id);
        return () => void mockMounted.delete(memory.id);
      }, [memory.id]);
      return null;
    },
  };
});

const WIDTH = 750;
const HEIGHT = 1334;
const memories = Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, capturedAt: i }) as OpenMemory);
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));
const list = () => screen.container.queryAll((el) => el.type === 'RCTScrollView')[0]!;

async function swipeTo(page: number) {
  await fireEvent.scroll(list(), {
    nativeEvent: {
      contentOffset: { x: WIDTH * page, y: 0 },
      contentSize: { width: WIDTH * memories.length, height: HEIGHT },
      layoutMeasurement: { width: WIDTH, height: HEIGHT },
    },
    timeStamp: page * 1000,
  });
  await settle();
}

test('the first page lets go of its photo or video once it is far away', async () => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  const view = await render(<Gallery memories={memories} />);
  await fireEvent(list(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: HEIGHT } } });
  await fireEvent(list(), 'contentSizeChange', WIDTH * memories.length, HEIGHT);
  await settle();

  await swipeTo(1);
  expect(mockMounted).toContain('m0');
  await swipeTo(2);
  expect(mockMounted).not.toContain('m0');
  await swipeTo(10);
  expect(mockMounted).not.toContain('m0');
  expect(mockMounted).toContain('m10');
  await swipeTo(1);
  expect(mockMounted).toContain('m0');

  // Fewer memories than the page it was on, as when a place locks: the first page is there again.
  await swipeTo(10);
  await view.rerender(<Gallery memories={memories.slice(0, 1)} />);
  expect(mockMounted).toContain('m0');
  await view.unmount();
});

test('the page counter sits on a dark label that swipes pass through', async () => {
  const view = await render(<Gallery memories={memories.slice(0, 5)} />);
  const label = screen.getByTestId('caption-backing');
  expect(within(label).getByText(strings.look.page(1, 5))).toBeTruthy();
  expect(label.parent).toHaveProp('pointerEvents', 'none');
  await view.rerender(<Gallery memories={memories.slice(0, 1)} />);
  expect(screen.queryByTestId('caption-backing')).toBeNull();
});
