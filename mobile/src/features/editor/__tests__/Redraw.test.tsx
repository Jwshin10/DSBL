import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { readDoodle } from '@/core/doodle';
import { strings } from '@/strings';

import { MemoryEditor } from '../MemoryEditor';

/** How often the picture and any icon, which every tool has, were drawn. */
let mockPictures = 0;
let mockIcons = 0;
jest.mock('expo-image', () => ({ Image: () => (mockPictures++, null) }));
jest.mock('@/ui/pixel/Icon', () => ({ Icon: () => (mockIcons++, null) }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('@/services/native/previews', () => ({ previews: { request: () => () => undefined } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const onDone = jest.fn();
const press = (name: string) => act(async () => void fireEvent.press(screen.getByRole('button', { name })));
const marks = async () => {
  await press(strings.doodle.done);
  return readDoodle(onDone.mock.lastCall![0].doodle)?.marks ?? [];
};
const touch = (event: string, x: number, y = x) =>
  act(async () => void fireEvent(screen.getByTestId('editor-canvas'), event, {
    nativeEvent: { locationX: x, locationY: y, pageX: x, pageY: y, touches: [{ pageX: x, pageY: y }] },
  }));
const reset = () => void (mockPictures = mockIcons = 0);

/** Two stickers on a square picture, 128 cells and 512 points each way, so a cell is four points. */
async function open() {
  await render(
    <MemoryEditor
      memory={{ kind: 'photo', note: null, doodle: '1.3k.3k;t0010a0a;t1011s1s', mediaUri: 'file:///a.jpg', thumbnailUri: null }}
      onDone={onDone} onCancel={jest.fn()}
    />,
  );
  await act(async () => void fireEvent(screen.getByTestId('editor-area'), 'layout', { nativeEvent: { layout: { width: 512, height: 512 } } }));
}

test('the tools are not drawn again as a finger draws', async () => {
  await open();
  await press(strings.doodle.drawTool);
  await touch('responderGrant', 10);
  reset();
  await touch('responderMove', 100);
  await touch('responderMove', 200, 50);
  // The line did grow.
  expect(mockPictures).toBe(2);
  expect(mockIcons).toBe(0);
  await touch('responderRelease', 200, 50);
  expect((await marks())[2]).toMatchObject({ kind: 'stroke', points: { length: 3 } });
});

test('a sticker is drawn again only when it reaches another cell or the bin', async () => {
  await open();
  await touch('responderGrant', 42);
  await touch('responderMove', 82);
  reset();
  await touch('responderMove', 82.5);
  await touch('responderMove', 83);
  expect(mockPictures).toBe(0);
  await touch('responderMove', 90);
  expect(mockPictures).toBe(1);
  await touch('responderMove', 256, 500);
  await touch('responderRelease', 256, 500);
  expect(await marks()).toHaveLength(1);
});

test('a sticker put back in the cell it came from still goes on top', async () => {
  await open();
  await touch('responderGrant', 42);
  await touch('responderMove', 82);
  await touch('responderMove', 42);
  await touch('responderMove', 42.5);
  await touch('responderRelease', 42.5);
  expect(await marks()).toMatchObject([{ sticker: 'star' }, { sticker: 'heart', at: { x: 10, y: 10 } }]);
});

test('typing draws neither the picture nor the tools again', async () => {
  await open();
  await press(strings.doodle.addText);
  reset();
  await act(async () => void fireEvent.changeText(screen.getByLabelText(strings.doodle.textLabel), 'Pier'));
  expect(mockPictures).toBe(0);
  await press(strings.doodle.done);
  expect((await marks())[2]).toMatchObject({ text: 'Pier' });

  await press(strings.memory.addNote);
  reset();
  await act(async () => void fireEvent.changeText(screen.getByLabelText(strings.doodle.noteLabel), 'Pier'));
  expect(mockPictures + mockIcons).toBe(0);
  // Cancelled, it is forgotten.
  await press(strings.common.cancel);
  await press(strings.memory.addNote);
  expect(screen.getByLabelText(strings.doodle.noteLabel).props.value).toBe('');
});
