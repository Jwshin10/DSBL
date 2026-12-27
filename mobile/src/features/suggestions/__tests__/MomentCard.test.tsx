import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { Moment } from '@/core/moments';
import type { FoundAsset } from '@/core/types';

import { MomentCard, Tile } from '../MomentCard';

const mockMake = jest.fn(async (uri: string) => `file:///small/${uri.slice(5)}.jpg`);
jest.mock('@/services/native/previews', () => {
  const { createPreviews } = jest.requireActual<typeof import('@/services/previews')>('@/services/previews');
  return { previews: createPreviews((uri) => mockMake(uri)) };
});
jest.mock('@/features/hooks', () => ({ useAreaName: () => 'Pier' }));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Image: ({ source }: { source: string }) => <View testID="picture" accessibilityLabel={source} /> };
});

const asset = (id: string, kind: 'photo' | 'video'): FoundAsset => ({
  assetID: `ph://${id}`, kind, capturedAt: 1_750_000_000_000, latitude: 51, longitude: 0,
  durationMs: kind === 'video' ? 4000 : null, pixelWidth: 100, pixelHeight: 100,
});

test('shows a picture of every photo and video, never the library address itself', async () => {
  const assets = [asset('one', 'photo'), asset('two', 'video')];
  const moment: Moment = {
    key: 'k', assets, coordinate: { latitude: 51, longitude: 0 }, startsAt: 1_750_000_000_000, missingLocation: [],
  } as unknown as Moment;
  const nothing = () => undefined;
  await render(<MomentCard moment={moment} onSave={nothing} onSkip={nothing} onNotNow={nothing} onChangeDate={nothing} />);
  await act(async () => undefined);
  const shown = screen.getAllByTestId('picture', { includeHiddenElements: true }).map((p) => p.props.accessibilityLabel as string);
  expect(shown).toEqual(['file:///small/one.jpg', 'file:///small/two.jpg']);
});

// Layout doesn't run in tests, so this only guards the style that keeps tiles from being 0 high.
test('tiles are not stretched by the row they wrap in', async () => {
  await render(<Tile asset={asset('one', 'photo')} selected={false} missing={false} label="Photo" onPress={() => undefined} />);
  await act(async () => undefined);
  expect(StyleSheet.flatten(screen.getByRole('checkbox').props.style)).toMatchObject({ aspectRatio: 1, alignSelf: 'flex-start' });
});
