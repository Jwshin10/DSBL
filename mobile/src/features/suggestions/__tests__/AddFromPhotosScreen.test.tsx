import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';
import { formatDateTime } from '@/ui/format';

import { AddFromPhotosScreen } from '../AddFromPhotosScreen';

const mockPick = jest.fn();
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: () => mockPick(),
  VideoExportPreset: { Passthrough: 0 },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), dismissAll: jest.fn() }) }));
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockSaving = jest.fn();
jest.mock('@/features/saving/SaveFlow', () => ({ SaveFlow: (props: object) => (mockSaving(props), null) }));
// Stands in for the editor: finishes with one dot.
jest.mock('@/features/doodle/DoodleEditor', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    DoodleEditor: ({ onDone }: { onDone: (doodle: string) => void }) => (
      <Pressable accessibilityRole="button" accessibilityLabel="drawn" onPress={() => onDone('1.1c.1c;s000000')} />
    ),
  };
});
jest.mock('@/features/saving/WhenStep', () => ({ WhenStep: () => null }));
jest.mock('@/features/saving/Preview', () => ({ Preview: () => null }));
jest.mock('@/features/hooks', () => ({ useAreaName: () => null, useAppActive: () => true }));
jest.mock('@/services/native/previews', () => ({ previews: { ready: () => null } }));
jest.mock('@/services/native/system', () => ({ makeID: () => 'made' }));
jest.mock('@/services/native/photos', () => ({ normalizeAssetID: (id: string) => `ph://${id}` }));
const mockLocation = jest.fn(async (_id: string) => ({ latitude: 51, longitude: 0 }));
const mockCapturedAt = jest.fn(async (_id: string) => new Date(2024, 0, 2, 3, 4).getTime());
jest.mock('@/services/app', () => ({
  photos: {
    access: async () => 'full',
    location: (id: string) => mockLocation(id),
    capturedAt: (id: string) => mockCapturedAt(id),
  },
}));

const picked = (assetId: string, exif: object | null) => ({
  assetId, exif, uri: `file:///${assetId}.jpg`, type: 'image', duration: null, width: 1, height: 1,
});
const date = { DateTimeOriginal: '2025:06:15 12:00:00' };
const gps = { GPSLatitude: 40, GPSLongitude: 70 };

async function open(...assets: object[]) {
  mockPick.mockResolvedValue({ canceled: false, assets });
  await render(<AddFromPhotosScreen />);
  await act(async () => void (await jest.advanceTimersByTimeAsync(500)));
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

test('does not ask the library about a photo that says when and where itself', async () => {
  await open(picked('full', { ...date, ...gps }));
  expect(screen.getByText(formatDateTime(new Date(2025, 5, 15, 12).getTime()))).toBeTruthy();
  expect(screen.queryByText(strings.suggestions.unknownDate)).toBeNull();
  expect(mockLocation).not.toHaveBeenCalled();
  expect(mockCapturedAt).not.toHaveBeenCalled();
});

test('asks the library for what the file does not say', async () => {
  await open(picked('bare', null), picked('dated', date), picked('placed', gps));
  expect(mockLocation.mock.calls).toEqual([['ph://bare'], ['ph://dated'], ['ph://placed']]);
  expect(screen.getByText(formatDateTime(new Date(2024, 0, 2, 3, 4).getTime()))).toBeTruthy();
});

test('saves a drawing with the photo it was made on', async () => {
  await open(picked('one', { ...date, ...gps }));
  await fireEvent.press(screen.getByRole('button', { name: strings.doodle.draw }));
  await fireEvent.press(screen.getByRole('button', { name: 'drawn' }));
  await fireEvent.press(screen.getByRole('button', { name: strings.suggestions.save(1) }));
  expect(mockSaving.mock.lastCall![0].drafts).toMatchObject([{ doodle: '1.1c.1c;s000000' }]);
});

test('keeps the note and the choice together without going through the photos on each letter', async () => {
  await open(picked('one', { ...date, ...gps }), picked('two', { ...date, ...gps }));
  const tiles = jest.spyOn(strings.suggestions, 'item');
  await fireEvent.changeText(screen.getByLabelText(strings.suggestions.notePlaceholder), 'us');
  expect(tiles).not.toHaveBeenCalled();
  await fireEvent.press(screen.getAllByRole('checkbox')[0]!);
  await fireEvent.press(screen.getByRole('button', { name: strings.suggestions.save(1) }));
  expect(mockSaving.mock.lastCall![0].drafts).toMatchObject([{ key: 'ph://two', note: 'us' }]);
  tiles.mockRestore();
});
