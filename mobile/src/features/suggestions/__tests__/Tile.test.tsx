import { render } from '@testing-library/react-native';

import type { FoundAsset } from '@/core/types';

import { Tile } from '../MomentCard';

const mockDrawn = jest.fn();
jest.mock('@/features/saving/Preview', () => ({ Preview: () => (mockDrawn(), null) }));
jest.mock('../LargeView', () => ({ LargeView: () => null }));
jest.mock('@/features/hooks', () => ({ useAreaName: () => null }));

const asset: FoundAsset = {
  assetID: 'ph://one', kind: 'video', capturedAt: 1_750_000_000_000, latitude: 51, longitude: 0,
  durationMs: 4000, pixelWidth: 100, pixelHeight: 100,
};
const press = () => undefined;
const tile = (changed: Partial<FoundAsset> = {}, selected = false) => (
  <Tile asset={{ ...asset, ...changed }} selected={selected} missing={false} label="Item" onPress={press} />
);

test('is drawn again only when something it shows changes', async () => {
  const { rerender } = await render(tile());
  expect(mockDrawn).toHaveBeenCalledTimes(1);
  // The same photo read from the database again.
  await rerender(tile());
  expect(mockDrawn).toHaveBeenCalledTimes(1);
  await rerender(tile({}, true));
  expect(mockDrawn).toHaveBeenCalledTimes(2);
  await rerender(tile({ durationMs: 5000 }, true));
  expect(mockDrawn).toHaveBeenCalledTimes(3);
  await rerender(tile({ durationMs: 5000, assetID: 'ph://two' }, true));
  expect(mockDrawn).toHaveBeenCalledTimes(4);
});
