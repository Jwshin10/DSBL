import { act, render, screen } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';

import { Gallery } from '../Gallery';

const mockList: { swipeTo?: (index: number) => void } = {};
// Every page at once, and a way to say which one is in view.
jest.mock('react-native/Libraries/Lists/FlatList', () => {
  const { Fragment } = jest.requireActual<typeof import('react')>('react');
  function FlatList({ data, renderItem, onViewableItemsChanged }: {
    data: { id: string }[];
    renderItem: (info: { item: { id: string }; index: number }) => React.ReactNode;
    onViewableItemsChanged: (info: { viewableItems: { index: number }[] }) => void;
  }) {
    mockList.swipeTo = (index) => onViewableItemsChanged({ viewableItems: [{ index }] });
    return data.map((item, index) => <Fragment key={item.id}>{renderItem({ item, index })}</Fragment>);
  }
  return { __esModule: true, default: FlatList };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../MemoryActions', () => ({ MemoryActions: () => null }));
jest.mock('../MemoryPage', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    MemoryPage: ({ memory, active }: { memory: { id: string }; active: boolean }) => (
      <Text>{`${memory.id} ${active ? 'playing' : 'waiting'}`}</Text>
    ),
  };
});

const memory = (id: string, capturedAt: number) => ({ id, capturedAt }) as OpenMemory;
const both = [memory('first', 1), memory('second', 2)];

test('the page left showing after the last one goes is the active one', async () => {
  const { rerender } = await render(<Gallery memories={both} />);
  await act(async () => mockList.swipeTo!(1));
  expect(screen.getByText('second playing')).toBeTruthy();

  await rerender(<Gallery memories={both.slice(0, 1)} />);
  expect(screen.getByText('first playing')).toBeTruthy();
}, 20_000);
