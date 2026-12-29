import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Moment } from '@/core/moments';
import type { FoundAsset } from '@/core/types';
import { strings } from '@/strings';

import { MomentCard } from '../MomentCard';

const mockDrawn = jest.fn();
jest.mock('@/features/doodle/DoodleButton', () => ({ DoodleStrip: () => (mockDrawn(), null) }));
jest.mock('@/features/saving/Preview', () => ({ Preview: () => null }));
jest.mock('../LargeView', () => ({ LargeView: () => null }));
jest.mock('@/features/hooks', () => ({ useAreaName: () => 'Pier' }));

// New objects each time, as when the database is read again.
const moment = (ids: string[]) => ({
  key: 'k', coordinate: { latitude: 51, longitude: 0 }, startsAt: 1_750_000_000_000, missingLocation: [],
  assets: ids.map((id): FoundAsset => ({
    assetID: id, kind: 'photo', capturedAt: 1_750_000_000_000, latitude: 51, longitude: 0,
    durationMs: null, pixelWidth: 1, pixelHeight: 1,
  })),
}) as Moment;

const card = (ids: string[], onSave = jest.fn(), onSkip = jest.fn()) => (
  <MomentCard moment={moment(ids)} onSave={onSave} onSkip={onSkip} onNotNow={() => undefined} onChangeDate={() => undefined} />
);

beforeEach(() => jest.clearAllMocks());

test('is drawn again only when what it shows changes', async () => {
  const view = await render(card(['one']));
  await view.rerender(card(['one']));
  expect(mockDrawn).toHaveBeenCalledTimes(1);
  await view.rerender(card(['one', 'two']));
  expect(mockDrawn).toHaveBeenCalledTimes(2);
});

test('still does what the screen last asked of it', async () => {
  const old = jest.fn();
  const view = await render(card(['one'], old, old));
  await fireEvent.press(screen.getByText(strings.suggestions.selectAll));
  const [save, skip] = [jest.fn(), jest.fn()];
  await view.rerender(card(['one'], save, skip));
  await fireEvent.press(screen.getByRole('button', { name: strings.suggestions.save(1) }));
  await fireEvent.press(screen.getByRole('button', { name: strings.suggestions.skip }));
  expect(save.mock.lastCall![0]).toMatchObject([{ assetID: 'one' }]);
  expect(skip).toHaveBeenCalled();
  expect(old).not.toHaveBeenCalled();
});

test('typing a note doesn’t go through the photos again', async () => {
  await render(card(['one', 'two']));
  await fireEvent.press(screen.getByText(strings.suggestions.selectAll));
  const [tiles, strips] = [jest.spyOn(strings.suggestions, 'item'), mockDrawn.mock.calls.length];
  await fireEvent.changeText(screen.getByLabelText(strings.suggestions.notePlaceholder), 'us');
  expect(screen.getByDisplayValue('us')).toBeTruthy();
  expect(tiles).not.toHaveBeenCalled();
  expect(mockDrawn).toHaveBeenCalledTimes(strips);
  tiles.mockRestore();
});
