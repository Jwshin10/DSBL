import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';

import { MemoryActions } from '../MemoryActions';

const mockRename = jest.fn();
const mockChanged = jest.fn();
const mockSnapshot = { places: [{ id: 'p1', name: '12 Elm Street' }] };
let mockState: { overview: { friends: { id: string; username: string }[] } | null } = { overview: { friends: [{ id: 'ana', username: 'ana' }] } };
jest.mock('@/services/app', () => ({
  friends: { subscribe: () => () => undefined, getSnapshot: () => mockState, sharedWith: () => [] },
  gate: {
    subscribe: () => () => undefined, getSnapshot: () => mockSnapshot,
    renamePlace: (...args: unknown[]) => mockRename(...args),
  },
  placesChanged: () => mockChanged(),
  shareMemory: () => undefined,
}));
jest.mock('@/services/native/location', () => ({ location: {} }));
jest.mock('@/features/saving/WhereStep', () => ({ WhereStep: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const press = (name: string) => act(async () => void fireEvent.press(screen.getByRole('button', { name })));

test('shows the place name while sharing, and renames the place', async () => {
  const memory = { id: 'm1', placeID: 'p1', kind: 'note', note: 'hi', from: null } as OpenMemory;
  await render(<MemoryActions memory={memory} onGone={() => undefined} />);
  await press(strings.share.edit);
  expect(screen.queryByText(strings.share.seeNamed('12 Elm Street'))).toBeNull();
  await press('ana');
  expect(screen.getByText(strings.share.seeNamed('12 Elm Street'))).toBeTruthy();
  await press(strings.share.changeName);
  await act(async () => void fireEvent.changeText(screen.getByLabelText(strings.place.renameLabel), 'Home'));
  await press(strings.share.useName);
  expect(mockRename).toHaveBeenCalledWith('p1', 'Home');
  expect(mockChanged).toHaveBeenCalled();
});

test('renames the place of a memory without sharing it, even with no account', async () => {
  mockState = { overview: null };
  mockRename.mockClear();
  const memory = { id: 'm1', placeID: 'p1', kind: 'note', note: 'hi', from: null } as OpenMemory;
  await render(<MemoryActions memory={memory} onGone={() => undefined} />);
  expect(screen.queryByRole('button', { name: strings.share.edit })).toBeNull();
  await press(strings.memory.place);
  expect(screen.getByText('12 Elm Street')).toBeTruthy();
  await press(strings.place.rename);
  await act(async () => void fireEvent.changeText(screen.getByLabelText(strings.place.renameLabel), ' Home '));
  await press(strings.common.save);
  expect(mockRename).toHaveBeenCalledWith('p1', 'Home');
  expect(screen.queryByLabelText(strings.place.renameLabel)).toBeNull();
});

test('a friend’s place can’t be renamed', async () => {
  const memory = { id: 'm1', placeID: 'p1', kind: 'note', note: 'hi', from: { id: 'ana', username: 'ana' } } as OpenMemory;
  await render(<MemoryActions memory={memory} onGone={() => undefined} />);
  expect(screen.queryByRole('button', { name: strings.memory.place })).toBeNull();
});
