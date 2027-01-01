import { fireEvent, render, screen } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';
import { captionBacking, darkTheme } from '@/ui/theme';

import { MemoryPage } from '../MemoryPage';

jest.mock('@/services/app', () => ({ clock: { now: () => 0 } }));
jest.mock('@/features/hooks', () => ({ useAppActive: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('expo', () => ({ ...jest.requireActual('expo'), useEvent: () => ({ status: 'readyToPlay' }) }));
jest.mock('expo-video', () => ({ useVideoPlayer: () => ({ play: jest.fn(), pause: jest.fn() }), VideoView: () => null }));

const memory = {
  id: 'm', kind: 'photo', mediaUri: 'file:///a.jpg', capturedAt: 0, timeZoneID: 'UTC', note: 'Chalkboard',
} as OpenMemory;

const zoom = (zoomScale: number) => fireEvent.scroll(screen.getByTestId('zoom'), { nativeEvent: { zoomScale } });

test('zooming hides what covers the photo, and zooming out brings it back', async () => {
  const onZoom = jest.fn();
  await render(<MemoryPage memory={memory} active onZoom={onZoom}><></></MemoryPage>);
  const note = () => screen.queryAllByText('Chalkboard')[0];

  expect(note()).toBeVisible();
  await zoom(2);
  expect(screen.queryAllByText('Chalkboard', { includeHiddenElements: true })[0]).not.toBeVisible();
  expect(onZoom).toHaveBeenLastCalledWith(true);
  await zoom(1);
  expect(note()).toBeVisible();
  expect(onZoom).toHaveBeenLastCalledWith(false);
});

test('a page swiped away is whole again', async () => {
  const onZoom = jest.fn();
  const { rerender } = await render(<MemoryPage memory={memory} active onZoom={onZoom} />);
  await zoom(3);
  await rerender(<MemoryPage memory={memory} active={false} onZoom={onZoom} />);

  expect(onZoom).toHaveBeenLastCalledWith(false);
  expect(screen.queryAllByText('Chalkboard')[0]).toBeVisible();
});

test.each(['photo', 'video', 'note'] as const)('a drawing on a %s can be hidden and shown again', async (kind) => {
  const drawn = { ...memory, kind, doodle: '1.1c.1c;s000000' };
  const layer = () => screen.queryByTestId('doodle', { includeHiddenElements: true });
  const { rerender } = await render(<MemoryPage memory={drawn} active />);
  expect(layer()).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: strings.doodle.hide }));
  expect(layer()).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: strings.doodle.show }));
  expect(layer()).toBeTruthy();
  // One that has been changed since it was hidden shows.
  await fireEvent.press(screen.getByRole('button', { name: strings.doodle.hide }));
  await rerender(<MemoryPage memory={{ ...drawn, doodle: '1.1c.1c;s000101' }} active />);
  expect(layer()).toBeTruthy();
});

test('a memory without a drawing has no button for it', async () => {
  await render(<MemoryPage memory={memory} active />);
  expect(screen.queryByRole('button', { name: strings.doodle.hide })).toBeNull();
});

const backings = () => screen.queryAllByTestId('caption-backing', { includeHiddenElements: true });

test.each(['photo', 'video'] as const)('the note and date on a %s share one dark label', async (kind) => {
  await render(<MemoryPage memory={{ ...memory, kind }} active />);
  expect(backings()).toHaveLength(1);
});

test('a note memory, already on black, has no label', async () => {
  await render(<MemoryPage memory={{ ...memory, kind: 'note' }} active />);
  expect(backings()).toHaveLength(0);
});

test('the label over white leaves the text at 4.5:1 or better', () => {
  const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const luminance = (rgb: number[]) => {
    const [r = 0, g = 0, b = 0] = rgb.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const { fill, opacity } = captionBacking;
  const behind = luminance(channels(fill).map((c) => c * opacity + 255 * (1 - opacity)));
  for (const text of [darkTheme.text, '#FFFFFF']) {
    expect((luminance(channels(text)) + 0.05) / (behind + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
});

test("a photo's label has the words written on it, until the edits are hidden", async () => {
  await render(<MemoryPage memory={{ ...memory, doodle: '1.1c.1c;x0100002s00:Our bench!' }} active />);
  const read = () => screen.queryByLabelText(/Text on the picture: Our bench!$/);
  expect(read()).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: strings.doodle.hide }));
  expect(read()).toBeNull();
  expect(screen.getByLabelText(new RegExp(`^${strings.look.photo}, `))).toBeTruthy();
});
