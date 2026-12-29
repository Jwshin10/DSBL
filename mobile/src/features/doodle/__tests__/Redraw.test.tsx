import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';

import { DoodleStrip } from '../DoodleButton';
import { DoodleEditor } from '../DoodleEditor';

let mockStickers = 0;
jest.mock('@/ui/pixel/stickers', () => {
  const { stickerRows } = jest.requireActual<typeof import('@/ui/pixel/stickers')>('@/ui/pixel/stickers');
  return { stickerRows: new Proxy(stickerRows, { get: (rows, name: keyof typeof stickerRows) => (mockStickers++, rows[name]) }) };
});
const mockPreview = jest.fn();
jest.mock('@/features/saving/Preview', () => ({ Preview: () => (mockPreview(), null) }));
jest.mock('@/services/native/previews', () => ({ previews: { request: () => () => undefined } }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

test('the colours and stickers are not drawn again as a finger moves', async () => {
  await render(<DoodleEditor uri={null} initial={null} onDone={jest.fn()} onCancel={jest.fn()} />);
  const canvas = () => screen.getByTestId('doodle-canvas');
  await act(async () => void fireEvent(canvas().parent!, 'layout', { nativeEvent: { layout: { width: 128, height: 128 } } }));
  const touch = (event: string, at: number) =>
    act(async () => void fireEvent(canvas(), event, { nativeEvent: { locationX: at, locationY: at } }));
  await touch('responderGrant', 1);
  mockStickers = 0;
  await touch('responderMove', 20);
  await touch('responderMove', 40);
  expect(mockStickers).toBe(0);
  // Once the line is down there is something to undo, so then they are.
  await touch('responderRelease', 40);
  expect(mockStickers).toBeGreaterThan(0);
  expect(screen.getByRole('button', { name: strings.doodle.undo })).toBeEnabled();
});

test('a sticker is drawn again only when it reaches another cell', async () => {
  await render(<DoodleEditor uri={null} initial={null} onDone={jest.fn()} onCancel={jest.fn()} />);
  const canvas = () => screen.getByTestId('doodle-canvas');
  await act(async () => void fireEvent(canvas().parent!, 'layout', { nativeEvent: { layout: { width: 128, height: 128 } } }));
  const touch = (event: string, at: number) =>
    act(async () => void fireEvent(canvas(), event, { nativeEvent: { locationX: at, locationY: at } }));
  await act(async () => void fireEvent.press(screen.getByRole('button', { name: strings.doodle.stickers.heart })));
  await touch('responderGrant', 20);
  mockStickers = 0;
  await touch('responderMove', 20.2);
  await touch('responderMove', 20.8);
  expect(mockStickers).toBe(0);
  await touch('responderMove', 40);
  expect(mockStickers).toBeGreaterThan(0);
});

test('a row of pictures is drawn again only where a drawing changed', async () => {
  const strip = (doodles: [string, string][]) => (
    <DoodleStrip
      items={['a', 'b'].map((key) => ({ key, uri: key, kind: 'photo' }))}
      doodles={new Map(doodles)}
      onChange={() => undefined}
    />
  );
  const view = await render(strip([]));
  mockPreview.mockClear();
  await view.rerender(strip([]));
  expect(mockPreview).not.toHaveBeenCalled();
  await view.rerender(strip([['b', '1.1c.1c;s000000']]));
  expect(mockPreview).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: strings.doodle.drawOn('photo', 2) })).toBeSelected();
});

test('a row of hundreds of pictures makes only those near the screen', async () => {
  await render(
    <DoodleStrip
      items={Array.from({ length: 300 }, (_, i) => ({ key: `${i}`, uri: `${i}`, kind: 'photo' }))}
      doodles={new Map()}
      onChange={() => undefined}
    />,
  );
  expect(screen.getByRole('button', { name: strings.doodle.drawOn('photo', 1) })).toBeTruthy();
  expect(screen.queryByRole('button', { name: strings.doodle.drawOn('photo', 300) })).toBeNull();
});
