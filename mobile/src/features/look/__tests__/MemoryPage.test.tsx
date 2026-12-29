import { fireEvent, render, screen } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';

import { MemoryPage } from '../MemoryPage';

jest.mock('@/services/app', () => ({ clock: { now: () => 0 } }));
jest.mock('@/features/hooks', () => ({ useAppActive: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));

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
