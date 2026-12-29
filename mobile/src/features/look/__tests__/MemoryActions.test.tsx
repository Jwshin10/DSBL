import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';

import { HoldPage } from '../holdPage';
import { MemoryActions } from '../MemoryActions';

const mockRename = jest.fn();
const mockChanged = jest.fn();
const mockSetDoodle = jest.fn();
// Stands in for the editor: shows what it was given, and finishes with one dot.
jest.mock('@/features/doodle/DoodleEditor', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    DoodleEditor: ({ uri, video, onDone }: { uri: string | null; video?: boolean; onDone: (doodle: string) => void }) => (
      <Pressable accessibilityRole="button" accessibilityLabel="drawn" onPress={() => onDone('1.1c.1c;s000000')}>
        <Text>{`on ${uri} ${Boolean(video)}`}</Text>
      </Pressable>
    ),
  };
});
const mockSnapshot = { places: [{ id: 'p1', name: '12 Elm Street' }] };
let mockState: { overview: { friends: { id: string; username: string }[] } | null } = { overview: { friends: [{ id: 'ana', username: 'ana' }] } };
jest.mock('@/services/app', () => ({
  friends: { subscribe: () => () => undefined, getSnapshot: () => mockState, sharedWith: () => [] },
  gate: {
    subscribe: () => () => undefined, getSnapshot: () => mockSnapshot,
    renamePlace: (...args: unknown[]) => mockRename(...args),
    setDoodle: (...args: unknown[]) => mockSetDoodle(...args),
  },
  placesChanged: () => mockChanged(),
  shareMemory: () => undefined,
}));
// Like iOS, says when it is gone. The usual stand-in never does.
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const { useEffect, useRef } = jest.requireActual<typeof import('react')>('react');
  function Modal({ visible = true, onDismiss, children }: { visible?: boolean; onDismiss?: () => void; children: React.ReactNode }) {
    const was = useRef(visible);
    useEffect(() => {
      if (was.current && !visible) onDismiss?.();
      was.current = visible;
    });
    return visible ? children : null;
  }
  return { __esModule: true, default: Modal };
});
jest.mock('@/services/native/location', () => ({ location: {} }));
jest.mock('@/features/saving/WhereStep', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    WhereStep: ({ onClose }: { onClose: () => void }) => (
      <Pressable accessibilityRole="button" accessibilityLabel="leave the map" onPress={onClose} />
    ),
  };
});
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

test.each([
  ['photo', 'file:///a.jpg', 'file:///t.jpg', 'on file:///a.jpg false'],
  ['video', 'file:///a.mov', 'file:///t.jpg', 'on file:///t.jpg false'],
  ['video', 'file:///a.mov', null, 'on file:///a.mov true'],
  ['note', null, null, 'on null false'],
] as const)('draws on your own %s and keeps it (%s, %s)', async (kind, mediaUri, thumbnailUri, backdrop) => {
  const onChanged = jest.fn();
  const memory = { id: 'm1', placeID: 'p1', kind, mediaUri, thumbnailUri, note: 'hi', doodle: null, from: null } as OpenMemory;
  await render(<MemoryActions memory={memory} onChanged={onChanged} onGone={() => undefined} />);
  await press(kind === 'note' ? strings.doodle.drawNote : strings.doodle.draw);
  expect(screen.getByText(backdrop)).toBeTruthy();
  await press('drawn');
  expect(mockSetDoodle).toHaveBeenLastCalledWith('m1', '1.1c.1c;s000000');
  expect(onChanged).toHaveBeenCalledWith({ doodle: '1.1c.1c;s000000' });
  expect(screen.queryByRole('button', { name: 'drawn' })).toBeNull();
});

test('a friend’s memory can’t be drawn on', async () => {
  const memory = { id: 'm1', placeID: 'p1', kind: 'photo', doodle: null, from: { id: 'ana', username: 'ana' } } as OpenMemory;
  await render(<MemoryActions memory={memory} onGone={() => undefined} />);
  expect(screen.queryByRole('button', { name: strings.doodle.draw })).toBeNull();
});

test('the video behind waits while the map for moving a memory covers it', async () => {
  const hold = jest.fn();
  const memory = { id: 'm1', placeID: 'p1', kind: 'video', note: null, from: null } as OpenMemory;
  await render(<HoldPage.Provider value={hold}><MemoryActions memory={memory} onGone={() => undefined} /></HoldPage.Provider>);
  await press(strings.memory.place);
  await press(strings.place.moveMemory);
  expect(hold).toHaveBeenLastCalledWith(true);
  await press('leave the map');
  expect(hold).toHaveBeenLastCalledWith(false);
});
