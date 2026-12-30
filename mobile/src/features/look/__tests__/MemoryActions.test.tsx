import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';

import { MemoryActions } from '../MemoryActions';

const mockRename = jest.fn();
const mockChanged = jest.fn();
const mockSetDoodle = jest.fn();
const mockSetNote = jest.fn();
type EditorProps = { memory: { note: string | null; doodle: string | null }; onDone: (edit: object) => void };
// Stands in for the editor: finishes with one dot, or with other words.
jest.mock('@/features/editor/MemoryEditor', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    MemoryEditor: ({ memory, onDone }: EditorProps) => (
      <>
        <Text accessibilityRole="button" onPress={() => onDone({ note: memory.note, doodle: '1.1c.1c;s000000' })}>drawn</Text>
        <Text accessibilityRole="button" onPress={() => onDone({ note: 'new words', doodle: memory.doodle })}>written</Text>
        <Text accessibilityRole="button" onPress={() => onDone({ note: memory.note, doodle: memory.doodle })}>untouched</Text>
      </>
    ),
  };
});
const mockSnapshot = { places: [{ id: 'p1', name: '12 Elm Street' }] };
let mockState: { overview: { friends: { id: string; username: string }[] } | null } = { overview: { friends: [{ id: 'ana', username: 'ana' }] } };
let mockShare: object | null = null;
jest.mock('@/services/app', () => ({
  friends: { subscribe: () => () => undefined, getSnapshot: () => mockState, sharedWith: () => [], shareState: () => mockShare },
  gate: {
    subscribe: () => () => undefined, getSnapshot: () => mockSnapshot,
    renamePlace: (...args: unknown[]) => mockRename(...args),
    setDoodle: (...args: unknown[]) => mockSetDoodle(...args),
    setNote: (...args: unknown[]) => mockSetNote(...args),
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
  await press(strings.share.onlyYou);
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

test.each(['photo', 'video', 'note'] as const)('edits your own %s and keeps only what changed', async (kind) => {
  mockSetDoodle.mockClear();
  mockSetNote.mockClear();
  mockChanged.mockClear();
  const onChanged = jest.fn();
  const memory = { id: 'm1', placeID: 'p1', kind, note: 'hi', doodle: null, from: null } as OpenMemory;
  await render(<MemoryActions memory={memory} onChanged={onChanged} onGone={() => undefined} />);
  const edit = strings.doodle.edit(kind);

  await press(edit);
  await press('drawn');
  expect(mockSetDoodle).toHaveBeenCalledWith('m1', '1.1c.1c;s000000');
  expect(mockSetNote).not.toHaveBeenCalled();
  expect(onChanged).toHaveBeenLastCalledWith({ note: 'hi', doodle: '1.1c.1c;s000000' });
  expect(screen.queryByRole('button', { name: 'drawn' })).toBeNull();

  await press(edit);
  await press('written');
  expect(mockSetNote).toHaveBeenCalledWith('m1', 'new words');
  expect(mockSetDoodle).toHaveBeenCalledTimes(1);

  mockChanged.mockClear();
  await press(edit);
  await press('untouched');
  expect(mockChanged).not.toHaveBeenCalled();
});

test('a friend’s memory can’t be edited', async () => {
  const memory = { id: 'm1', placeID: 'p1', kind: 'photo', doodle: null, from: { id: 'ana', username: 'ana' } } as OpenMemory;
  await render(<MemoryActions memory={memory} onGone={() => undefined} />);
  expect(screen.queryByRole('button', { name: strings.doodle.edit('photo') })).toBeNull();
});

test.each([
  [null, strings.share.onlyYou],
  [{ people: ['ana'], has: ['ana'], removing: [], status: 'sent' }, 'Shared with ana'],
  [{ people: ['ana', 'jo'], has: ['ana', 'jo'], removing: [], status: 'sent' }, 'Shared with ana and jo'],
  [{ people: ['ana', 'jo', 'mo', 'al'], has: ['ana', 'jo', 'mo', 'al'], removing: [], status: 'sent' }, 'Shared with 4 friends'],
  [{ people: ['ana'], has: [], removing: [], status: 'waiting' }, 'For ana · not sent yet'],
  [{ people: ['ana'], has: ['ana'], removing: [], status: 'waiting' }, 'Shared with ana · latest change not sent yet'],
  [{ people: ['ana', 'jo'], has: ['ana'], removing: [], status: 'waiting' }, 'Shared with ana · not sent to jo yet'],
  [{ people: ['ana'], has: [], removing: [], status: 'tooLarge' }, 'For ana · too large to share'],
  [{ people: ['ana'], has: [], removing: [], status: 'unsupported' }, 'For ana · the server doesn’t take this file'],
  [{ people: ['ana'], has: [], removing: [], status: 'noRoom' }, 'For ana · no room on the server'],
  [{ people: ['ana'], has: [], removing: ['jo'], status: 'waiting' }, 'For ana · still stopping for jo'],
  [{ people: [], has: [], removing: ['jo'], status: 'stopping' }, 'Still stopping for jo'],
  [{ people: [], has: [], removing: [], status: 'stopping' }, 'Still stopping'],
])('says who can open the memory: %j', async (share, words) => {
  mockState = { overview: { friends: ['ana', 'jo', 'mo', 'al'].map((id) => ({ id, username: id })) } };
  mockShare = share;
  const memory = { id: 'm1', placeID: 'p1', kind: 'video', note: null, from: null } as OpenMemory;
  await render(<MemoryActions memory={memory} onGone={() => undefined} />);
  expect(screen.getByRole('button', { name: words })).toBeTruthy();
});

test('says nothing about sharing when signed out or with no friends', async () => {
  mockShare = null;
  for (const overview of [null, { friends: [] }]) {
    mockState = { overview };
    const memory = { id: 'm1', placeID: 'p1', kind: 'note', note: 'hi', from: null } as OpenMemory;
    const { unmount } = await render(<MemoryActions memory={memory} onGone={() => undefined} />);
    expect(screen.queryByRole('button', { name: strings.share.onlyYou })).toBeNull();
    await unmount();
  }
});
