import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import { readDoodle, writeDoodle, type Mark } from '@/core/doodle';
import { tuning } from '@/core/tuning';
import { strings } from '@/strings';

import { MemoryEditor, type Editable } from '../MemoryEditor';

jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (props: object) => <View {...props} /> };
});
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
const mockPreview = jest.fn((..._args: unknown[]) => () => undefined);
jest.mock('@/services/native/previews', () => ({ previews: { request: (...args: unknown[]) => mockPreview(...args) } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const press = (name: string) => act(async () => void fireEvent.press(screen.getByRole('button', { name })));
const canvas = () => screen.getByTestId('editor-canvas');

/** A note's paper is square, 128 cells each way; this makes a cell one point. */
async function open(memory: Partial<Editable> = {}) {
  const onDone = jest.fn();
  const onCancel = jest.fn();
  const full: Editable = { kind: 'note', note: 'hi', doodle: null, mediaUri: null, thumbnailUri: null, ...memory };
  await render(<MemoryEditor memory={full} onDone={onDone} onCancel={onCancel} />);
  await act(async () => void fireEvent(screen.getByTestId('editor-area'), 'layout', { nativeEvent: { layout: { width: 128, height: 128 } } }));
  const done = async () => {
    await press(strings.doodle.done);
    const edit = onDone.mock.calls.at(-1)![0] as { note: string | null; doodle: string | null };
    return { note: edit.note, doodle: edit.doodle, marks: readDoodle(edit.doodle)?.marks ?? [] };
  };
  return { onDone, onCancel, done };
}

type At = [number, number];
/** One finger, or two: where each is, on the canvas and so on the screen. */
const touch = (event: string, ...fingers: At[]) => {
  const touches = fingers.map(([pageX, pageY]) => ({ pageX, pageY }));
  const [x, y] = fingers[0]!;
  return act(async () => void fireEvent(canvas(), event, { nativeEvent: { locationX: x, locationY: y, pageX: x, pageY: y, touches } }));
};

async function drag(from: At, to: At) {
  await touch('responderGrant', from);
  await touch('responderMove', to);
  await touch('responderRelease', to);
}

async function type(text: string) {
  await act(async () => void fireEvent.changeText(screen.getByLabelText(strings.doodle.textLabel), text));
}

const heart = (at: { x: number; y: number }, more: object = {}): Mark =>
  ({ kind: 'sticker', sticker: 'heart', colour: 0, brush: 1, at, ...more });

async function stick() {
  await press(strings.doodle.stickerTool);
  await press(strings.doodle.stickers.heart);
}

test('a finger draws only once the pencil is on, in the chosen colour and size', async () => {
  const { done } = await open();
  await press(strings.doodle.drawTool);
  await press(strings.doodle.colours[2]!);
  await press(strings.doodle.sizes[1]!);
  await drag([10, 10], [500, 10]);
  expect((await done()).marks).toEqual([
    { kind: 'stroke', colour: 2, brush: 1, points: [{ x: 10, y: 10 }, { x: 127, y: 10 }] },
  ]);
});

test('tapping the picture types a caption there', async () => {
  const { done } = await open();
  await drag([20, 30], [20, 30]);
  await type('  Summer  ');
  await press(strings.doodle.done);
  expect((await done()).marks).toEqual([
    { kind: 'text', text: 'Summer', style: 'bar', colour: 0, at: { x: 64, y: 30 }, size: 100, turn: 0 },
  ]);
});

test('text can be restyled, recoloured, changed and emptied away', async () => {
  const { done } = await open();
  await press(strings.doodle.addText);
  await type('one');
  await press(`${strings.doodle.textStyle}: ${strings.doodle.textStyles.bar}`);
  await press(strings.doodle.colours[6]!);
  await press(strings.doodle.done);
  expect((await done()).marks[0]).toMatchObject({ text: 'one', style: 'big', colour: 6, at: { x: 64, y: 64 } });
  // A tap on it opens it again.
  await drag([64, 64], [64, 64]);
  await type('two');
  await act(async () => void fireEvent.press(screen.getByTestId('typing-background', { includeHiddenElements: true })));
  expect((await done()).marks).toHaveLength(1);
  expect((await done()).marks[0]).toMatchObject({ text: 'two' });
  await drag([64, 64], [64, 64]);
  await type('   ');
  await press(strings.doodle.done);
  expect((await done()).doodle).toBeNull();
});

test('long or enlarged words never cover the way out while being typed', async () => {
  // Big text pinched to four times its size.
  const { done } = await open({ doodle: '1.3k.3k;x011s1sb400:huge' });
  await drag([64, 64], [64, 64]);
  const input = () => screen.getByLabelText(strings.doodle.textLabel);
  // Typed at normal size: 11 hundredths of the picture's width.
  expect(input()).toHaveStyle({ fontSize: 128 * 0.11 });
  await type('a\n'.repeat(100));
  await act(async () => void fireEvent(screen.getByTestId('typing-room'), 'layout', { nativeEvent: { layout: { height: 200 } } }));
  // The box stays inside the room between the buttons and the keyboard, and what overflows is cut off.
  expect(input()).toHaveStyle({ maxHeight: 200 - 128 * 0.11 });
  expect(screen.getByTestId('typing-room')).toHaveStyle({ overflow: 'hidden' });
  await press(strings.doodle.done);
  expect((await done()).marks[0]).toMatchObject({ size: 400 });
});

test('a sticker lands in the middle and is dragged where it belongs', async () => {
  const { done } = await open();
  await stick();
  expect((await done()).marks).toEqual([heart({ x: 64, y: 64 })]);
  await drag([64, 64], [30, 40]);
  expect((await done()).marks).toEqual([heart({ x: 30, y: 40 })]);
  await press(strings.doodle.undo);
  expect((await done()).marks).toEqual([heart({ x: 64, y: 64 })]);
});

test('a second finger makes a sticker bigger and turns it', async () => {
  const { done } = await open();
  await stick();
  await touch('responderGrant', [64, 64]);
  await touch('responderMove', [64, 64], [84, 64]);
  await touch('responderMove', [64, 64], [64, 104]);
  // The finger left behind doesn't drag it.
  await touch('responderMove', [5, 5]);
  await touch('responderRelease', [5, 5]);
  expect((await done()).marks).toEqual([heart({ x: 64, y: 64 }, { size: 200, turn: 90 })]);
});

test('what is dragged to the bin is thrown away', async () => {
  const { done } = await open();
  await stick();
  await touch('responderGrant', [64, 64]);
  await touch('responderMove', [64, 92]);
  await touch('responderRelease', [64, 92]);
  expect((await done()).marks).toEqual([]);
});

test('VoiceOver can move, resize and delete what is on the picture', async () => {
  const { done } = await open();
  await stick();
  const action = (actionName: string) => act(async () => void fireEvent(
    screen.getByRole('button', { name: strings.doodle.stickerItem(strings.doodle.stickers.heart) }),
    'accessibilityAction', { nativeEvent: { actionName } },
  ));
  await action('bigger');
  await action('left');
  expect((await done()).marks).toEqual([heart({ x: 58, y: 64 }, { size: 125, turn: 0 })]);
  await action('delete');
  expect((await done()).marks).toEqual([]);
});

test('the note is changed in the same place, and a note memory keeps its words', async () => {
  const { done } = await open();
  await press(strings.memory.editNote);
  const input = () => screen.getByLabelText(strings.doodle.noteLabel);
  await act(async () => void fireEvent.changeText(input(), '  '));
  expect(screen.getByRole('button', { name: strings.doodle.noteDone })).toBeDisabled();
  await act(async () => void fireEvent.changeText(input(), ' new words '));
  await press(strings.doodle.noteDone);
  expect(await done()).toMatchObject({ note: 'new words', doodle: null });
});

test('a photo’s note can be added, or taken away', async () => {
  const { done } = await open({ kind: 'photo', note: null, mediaUri: 'file:///a.jpg' });
  await press(strings.memory.addNote);
  await act(async () => void fireEvent.changeText(screen.getByLabelText(strings.doodle.noteLabel), 'Pier'));
  await press(strings.doodle.noteDone);
  expect((await done()).note).toBe('Pier');
});

test('an earlier drawing is kept word for word unless it is changed', async () => {
  // With a part from a later version, which must not be lost by opening and closing.
  const code = '1.3k.3k;s000101;q-later';
  const { done, onCancel } = await open({ doodle: code });
  expect((await done()).doodle).toBe(code);
  await press(strings.doodle.cancel);
  expect(onCancel).toHaveBeenCalled();
  await press(strings.doodle.undo);
  expect((await done()).doodle).toBeNull();
});

test('leaving asks before throwing away what was changed', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const { onCancel } = await open();
  await stick();
  await press(strings.doodle.cancel);
  expect(onCancel).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0]![2] as AlertButton[];
  await act(async () => buttons.find((b) => b.style === 'destructive')!.onPress!());
  expect(onCancel).toHaveBeenCalled();
});

test.each([
  ['photo', 'file:///a.jpg', 'file:///t.jpg', 'file:///a.jpg'],
  ['video', 'file:///a.mov', 'file:///t.jpg', 'file:///t.jpg'],
  ['video', 'file:///a.mov', null, null],
] as const)('edits over the right picture for a %s (%s, %s)', async (kind, mediaUri, thumbnailUri, shown) => {
  mockPreview.mockClear();
  await open({ kind, note: null, mediaUri, thumbnailUri });
  const picture = screen.queryByTestId('editor-picture', { includeHiddenElements: true });
  if (shown) {
    expect(picture!.props.source).toBe(shown);
    expect(picture!.props.contentFit).toBe('contain');
  } else {
    // A video with no still has its first frame made.
    expect(mockPreview).toHaveBeenCalledWith(mediaUri, 'video', expect.any(Function));
  }
});

test('says on a dark label, which touches pass through, that nothing more fits', async () => {
  const points = Array.from({ length: Math.floor((tuning.doodleMaxLength - 11) / 4) }, () => ({ x: 1, y: 1 }));
  await open({ doodle: writeDoodle({ width: 128, height: 128, marks: [{ kind: 'stroke', colour: 0, brush: 0, points }] }) });
  await stick();
  const label = screen.getByTestId('caption-backing');
  expect(within(label).getByText(strings.doodle.full)).toBeTruthy();
  expect(label.parent).toHaveProp('pointerEvents', 'none');
});
