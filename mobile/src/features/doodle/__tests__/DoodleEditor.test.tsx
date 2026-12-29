import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import { readDoodle } from '@/core/doodle';
import { strings } from '@/strings';

import { DoodleEditor } from '../DoodleEditor';

jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (props: object) => <View testID="picture" {...props} /> };
});
jest.mock('@/services/native/previews', () => ({ previews: { request: jest.fn(() => () => undefined) } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const press = (name: string) => act(async () => void fireEvent.press(screen.getByRole('button', { name })));
const canvas = () => screen.getByTestId('doodle-canvas');

/** Paper is square, 128 cells each way; this makes a cell one point. */
async function open(initial: string | null = null) {
  const onDone = jest.fn<void, [string | null]>();
  const onCancel = jest.fn();
  await render(<DoodleEditor uri={null} initial={initial} onDone={onDone} onCancel={onCancel} />);
  await act(async () => void fireEvent(canvas().parent!, 'layout', { nativeEvent: { layout: { width: 128, height: 128 } } }));
  const done = async () => {
    await press(strings.doodle.done);
    return readDoodle(onDone.mock.calls.at(-1)![0]);
  };
  return { onDone, onCancel, done };
}

const touch = (event: string, locationX: number, locationY: number) =>
  act(async () => void fireEvent(canvas(), event, { nativeEvent: { locationX, locationY } }));

async function draw(from: [number, number], to: [number, number]) {
  await touch('responderGrant', ...from);
  await touch('responderMove', ...to);
  await touch('responderRelease', ...to);
}

test('a finger draws a line in the chosen colour and size', async () => {
  const { done } = await open();
  await press(strings.doodle.colours[2]!);
  await press(strings.doodle.sizes[1]!);
  await draw([10, 10], [500, 10]);
  expect((await done())!.marks).toEqual([
    { kind: 'stroke', colour: 2, brush: 1, points: [{ x: 10, y: 10 }, { x: 127, y: 10 }] },
  ]);
});

test('the pen starts medium, and can be made smaller', async () => {
  const { done } = await open();
  await draw([1, 1], [5, 1]);
  await press(strings.doodle.sizes[2]!);
  await draw([1, 9], [5, 9]);
  expect((await done())!.marks.map((mark) => mark.brush)).toEqual([0, 2]);
});

test('a second finger on the picture doesn’t pull the line over to it', async () => {
  const { done } = await open();
  const by = (identifier: number, event: string, locationX: number, locationY: number) =>
    act(async () => void fireEvent(canvas(), event, { nativeEvent: { identifier, locationX, locationY } }));
  await by(1, 'responderGrant', 10, 10);
  await by(2, 'responderMove', 100, 100);
  await by(1, 'responderMove', 20, 10);
  await by(1, 'responderRelease', 20, 10);
  expect((await done())!.marks).toMatchObject([{ points: [{ x: 10, y: 10 }, { x: 20, y: 10 }] }]);
});

test('a sticker goes where the finger lifts', async () => {
  const { done } = await open();
  await press(strings.doodle.stickers.heart);
  await draw([10, 10], [60, 70]);
  expect((await done())!.marks).toEqual([{ kind: 'sticker', sticker: 'heart', colour: 0, brush: 0, at: { x: 60, y: 70 } }]);
});

test('undo takes back the last thing, and clearing can be undone', async () => {
  const { done } = await open();
  await draw([1, 1], [5, 1]);
  await draw([1, 9], [5, 9]);
  await press(strings.doodle.undo);
  expect((await done())!.marks).toHaveLength(1);
  await press(strings.doodle.clear);
  expect(await done()).toBeNull();
  await press(strings.doodle.undo);
  expect((await done())!.marks).toHaveLength(1);
});

test('an earlier drawing can be added to and taken apart', async () => {
  const { done, onCancel } = await open('1.3k.3k;s000101;s100202');
  await press(strings.doodle.cancel);
  expect(onCancel).toHaveBeenCalled();
  await press(strings.doodle.undo);
  expect((await done())!.marks).toHaveLength(1);
});

test('leaving asks before throwing away what was drawn', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const { onCancel } = await open();
  await draw([1, 1], [5, 1]);
  await press(strings.doodle.cancel);
  expect(onCancel).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0]![2] as AlertButton[];
  await act(async () => buttons.find((b) => b.style === 'destructive')!.onPress!());
  expect(onCancel).toHaveBeenCalled();
});

test('the picture is shown whole, never stretched', async () => {
  await render(<DoodleEditor uri="file:///a.jpg" initial={null} onDone={jest.fn()} onCancel={jest.fn()} />);
  const picture = () => screen.getByTestId('picture', { includeHiddenElements: true });
  await act(async () => void fireEvent(picture(), 'load', { source: { width: 3000, height: 4001 } }));
  expect(picture().props.contentFit).toBe('contain');
});
