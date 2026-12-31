import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Alert } from 'react-native';

import type { MemoryEditorProps } from '@/features/editor/MemoryEditor';
import { LockedError, type OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { formatDistance } from '@/ui/format';

import { Sealed } from '../Sealed';

jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
let mockPictures = 0;
jest.mock('expo-image', () => ({ Image: () => (mockPictures++, null) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  // As the real one, the same style each time.
  const style = {};
  const value = (v: number) => ({ get: () => v, set: () => undefined });
  return {
    __esModule: true, default: { View }, FadeIn: { delay: () => undefined },
    useAnimatedStyle: () => style, useReducedMotion: () => true, useSharedValue: value, withSequence: jest.fn(),
  };
});
let mockEditor: MemoryEditorProps | null = null;
jest.mock('@/features/editor/MemoryEditor', () => ({
  MemoryEditor: (props: MemoryEditorProps) => {
    mockEditor = props;
    const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
    return <Text>editor</Text>;
  },
}));
let mockSnapshot = { places: [{ id: 'p', name: 'Pier', open: false, seal: null }, { id: 'q', open: false, seal: null }] };
const mockMemories = new Map<string, OpenMemory>();
const mockListeners = new Set<() => void>();
const mockSetSeal = jest.fn();
const mockEdit = jest.fn();
const mockPlacesChanged = jest.fn();
const mockDiscard = jest.fn();
jest.mock('@/services/app', () => ({
  gate: {
    subscribe: (listener: () => void) => (mockListeners.add(listener), () => mockListeners.delete(listener)),
    getSnapshot: () => mockSnapshot,
    setSeal: (...args: unknown[]) => mockSetSeal(...args),
    justSaved: (id: string) => mockMemories.get(id) ?? null,
    editJustSaved: (...args: unknown[]) => mockEdit(...args),
    discardJustSaved: (...args: unknown[]) => mockDiscard(...args),
  },
  placesChanged: () => mockPlacesChanged(),
}));
jest.mock('@/ui', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const Button = ({ label, onPress }: { label: string; onPress: () => void }) => <Text onPress={onPress}>{label}</Text>;
  const RoundButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <Text accessibilityRole="button" onPress={onPress}>{label}</Text>
  );
  return {
    Button, RoundButton, Icon: () => null, PixelDisc: () => null, PixelFrame: () => null, paperTheme: {}, space: {},
    T: Text, useTheme: () => ({}),
  };
});

const memory = (id: string, over: Partial<OpenMemory> = {}): OpenMemory => ({
  id, placeID: 'p', kind: 'photo', capturedAt: 0, timeZoneID: 'UTC', heading: null, note: null, doodle: null,
  mediaUri: `file:///${id}.jpg`, thumbnailUri: null, from: null, ...over,
});
const show = (memoryIDs: string[], props: { placeIDs?: string[]; rough?: number; onDone?: () => void } = {}) =>
  render(<Sealed placeIDs={['p']} rough={null} onDone={jest.fn()} {...props} memoryIDs={memoryIDs} />);
const button = (name: string) => screen.queryByRole('button', { name });
const press = (name: string) => act(async () => void fireEvent.press(screen.getByRole('button', { name })));
const finishEditing = (note: string | null, doodle: string | null) =>
  act(async () => mockEditor!.onDone({ note, doodle }));

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
beforeEach(() => {
  jest.clearAllMocks();
  mockEditor = null;
  mockSnapshot.places[0]!.open = false;
  mockMemories.clear();
  mockMemories.set('a', memory('a'));
});

test('stays until Done is tapped: nothing around the picture closes it', async () => {
  jest.useFakeTimers();
  const onDone = jest.fn();
  await show(['a'], { onDone });
  await act(async () => jest.advanceTimersByTime(60_000));
  await act(async () => void fireEvent.press(screen.getByTestId('saved-picture')));
  await press(strings.doodle.edit('photo'));
  // There is no tappable background to catch a finger that just misses the pencil.
  expect(screen.queryByTestId('sealed-background', { includeHiddenElements: true })).toBeNull();
  expect(onDone).not.toHaveBeenCalled();
  await act(async () => void fireEvent.press(screen.getByText(strings.common.done)));
  expect(onDone).toHaveBeenCalledTimes(1);
  jest.useRealTimers();
});

test('says what was saved, how rough the location was, and that it can be edited while locked', async () => {
  const shown = await show(['a'], { rough: 60 });
  const warning = strings.saving.sealedRough(formatDistance(60));
  expect(screen.getByText(warning)).toBeTruthy();
  expect(announce).toHaveBeenLastCalledWith(expect.stringContaining(warning));
  expect(screen.getByText(strings.saving.editNow)).toBeTruthy();
  await shown.unmount();

  mockSnapshot.places[0]!.open = true;
  await show(['a']);
  expect(screen.getByText(strings.saving.sealedOpen)).toBeTruthy();
  expect(screen.queryByText(strings.saving.editNow)).toBeNull();
});

test('edits the memory through the gate and shares the change', async () => {
  mockMemories.set('a', memory('a', { kind: 'note', note: 'old', mediaUri: null }));
  mockEdit.mockImplementation((id: string, edit: { note: string }) => {
    mockMemories.set(id, memory(id, { kind: 'note', note: edit.note }));
  });
  await show(['a']);
  expect(screen.getByText('old')).toBeTruthy();
  await press(strings.doodle.edit('note'));
  expect(mockEditor!.memory).toMatchObject({ note: 'old' });
  await finishEditing('new', '1.1c.1c;s000101');
  expect(mockEdit).toHaveBeenCalledWith('a', { note: 'new', doodle: '1.1c.1c;s000101' });
  expect(mockPlacesChanged).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('editor')).toBeNull();
  expect(screen.getByText('new')).toBeTruthy();
});

test('leaves everything alone when the editor is cancelled or nothing changed', async () => {
  await show(['a']);
  await press(strings.doodle.edit('photo'));
  await act(async () => mockEditor!.onCancel());
  expect(screen.queryByText('editor')).toBeNull();
  await press(strings.doodle.edit('photo'));
  await finishEditing(null, null);
  expect(mockEdit).not.toHaveBeenCalled();
  expect(mockPlacesChanged).not.toHaveBeenCalled();
});

test('says so when an edit can no longer be made', async () => {
  mockEdit.mockImplementation(() => {
    throw new LockedError();
  });
  await show(['a']);
  await press(strings.doodle.edit('photo'));
  await finishEditing('late', null);
  expect(alert).toHaveBeenCalledWith(strings.look.lockedTitle, strings.memory.lockedNow);
  expect(mockPlacesChanged).not.toHaveBeenCalled();
});

test('gives each of several its own edit button', async () => {
  mockMemories.set('b', memory('b', { kind: 'video' }));
  await show(['a', 'b']);
  expect(button(strings.doodle.edit('photo', 1))).toBeTruthy();
  await press(strings.doodle.edit('video', 2));
  expect(mockEditor!.memory).toMatchObject({ mediaUri: 'file:///b.jpg' });
});

test('shows no picture or edit button for what may no longer be shown', async () => {
  mockMemories.clear();
  await show(['a']);
  expect(screen.queryByTestId('saved-picture')).toBeNull();
  expect(button(strings.doodle.edit('photo'))).toBeNull();
  expect(screen.queryByText(strings.saving.editNow)).toBeNull();
  expect(screen.getByText(strings.common.done)).toBeTruthy();
});

test('stamps the chosen seal and stays open', async () => {
  const onDone = jest.fn();
  await show(['a'], { onDone });
  await press(strings.seal.names.cat);
  expect(mockSetSeal).toHaveBeenCalledWith('p', 'cat');
  expect(onDone).not.toHaveBeenCalled();
});

test('offers no seals when several places were saved to', async () => {
  await show(['a'], { placeIDs: ['p', 'q'] });
  expect(button(strings.seal.names.cat)).toBeNull();
});

const answer = (text: string) =>
  act(async () => alert.mock.lastCall![2]!.find((b) => b.text === text)!.onPress?.());
const pressText = (text: string) => act(async () => void fireEvent.press(screen.getByText(text)));

test('asks before discarding, and cancelling changes nothing', async () => {
  const onDone = jest.fn();
  await show(['a'], { onDone });
  await pressText(strings.saving.discard);
  expect(alert.mock.lastCall![0]).toBe('Are you sure you want to discard this memory?');
  await answer(strings.common.cancel);
  expect(mockDiscard).not.toHaveBeenCalled();
  expect(mockPlacesChanged).not.toHaveBeenCalled();
  expect(onDone).not.toHaveBeenCalled();
  expect(screen.getByTestId('saved-picture')).toBeTruthy();
});

test('discards everything just saved once confirmed, and closes', async () => {
  const onDone = jest.fn();
  mockMemories.set('b', memory('b'));
  await show(['a', 'b'], { onDone });
  await pressText(strings.saving.discard);
  expect(alert.mock.lastCall![0]).toBe(strings.saving.discardTitle(2));
  await answer(strings.saving.discard);
  expect(mockDiscard).toHaveBeenCalledWith(['a', 'b']);
  expect(mockPlacesChanged).toHaveBeenCalledTimes(1);
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(mockSetSeal).not.toHaveBeenCalled();
});

test('puts the seal back when discarding after choosing one', async () => {
  await show(['a']);
  await press(strings.seal.names.cat);
  await pressText(strings.saving.discard);
  await answer(strings.saving.discard);
  expect(mockSetSeal).toHaveBeenLastCalledWith('p', null);
});

/** A new location: the gate says so with a new snapshot of the same places. */
const fix = () => act(async () => {
  mockSnapshot = { ...mockSnapshot };
  mockListeners.forEach((listener) => listener());
});

test('a new location redraws neither the pictures nor an open editor', async () => {
  mockMemories.set('b', memory('b'));
  await show(['a', 'b']);
  await press(strings.doodle.edit('photo', 1));
  const { onDone, onCancel } = mockEditor!;
  // Read from the database again, so not the same objects.
  mockMemories.set('a', memory('a')).set('b', memory('b'));
  mockPictures = 0;
  await fix();
  expect(mockPictures).toBe(0);
  expect(mockEditor!.onDone).toBe(onDone);
  expect(mockEditor!.onCancel).toBe(onCancel);
});

test('a picture whose time is up goes with the next location', async () => {
  mockMemories.set('b', memory('b'));
  await show(['a', 'b']);
  mockMemories.delete('a');
  await fix();
  expect(button(strings.doodle.edit('photo', 1))).toBeNull();
  expect(button(strings.doodle.edit('photo', 2))).toBeTruthy();
  mockMemories.clear();
  await fix();
  expect(screen.queryByTestId('saved-picture')).toBeNull();
});
