import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { approximate } from '@/core/glows';
import { strings } from '@/strings';

import { PlaceSheet } from '../PlaceSheet';

let mockGlowFar = false;
const mockCorrectable = jest.fn((): { placeID: string }[] => []);

jest.mock('expo', () => ({ isRunningInExpoGo: () => true }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/features/hooks', () => ({ useData: (read: () => unknown) => read() }));
jest.mock('@/features/saving/RenamePlace', () => ({ RenamePlace: () => null }));
jest.mock('@/services/app', () => ({
  friends: {},
  gate: { correctable: () => mockCorrectable() },
  placesChanged: jest.fn(),
  settings: { get: () => mockGlowFar },
}));
jest.mock('@/ui', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native');
  return {
    Sheet: View,
    space: {},
    T: Text,
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => (
      <Pressable onPress={onPress}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});

const at = { latitude: 40.01, longitude: -73.9712 };
const place = { id: 'p', name: 'Pier', coordinate: at, friend: null, fetched: null, distance: 900, open: false, near: false, memoryCount: 1, seal: null };
const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();
const url = (c: typeof at) => `http://maps.apple.com/?daddr=${c.latitude.toFixed(6)},${c.longitude.toFixed(6)}`;

beforeEach(() => openURL.mockClear());

test.each([
  [false, strings.place.directions, at],
  [true, strings.place.directionsToArea, approximate(at)],
])('with far glows %s, routes only as closely as the map says', async (glowFar, label, to) => {
  mockGlowFar = glowFar;
  await render(<PlaceSheet place={place} onClose={jest.fn()} />);
  await fireEvent.press(screen.getByText(label));
  expect(openURL).toHaveBeenCalledWith(url(to));
}, 20_000);

test.each([{ open: true }, { near: true }])('offers no directions when %o', async (state) => {
  mockGlowFar = false;
  await render(<PlaceSheet place={{ ...place, ...state }} onClose={jest.fn()} />);
  expect(screen.queryByText(strings.place.directions)).toBeNull();
  expect(screen.getByText(strings.map.lookAround)).toBeTruthy();
});

test('walking about does not ask again whether an older place can be corrected', async () => {
  const view = await render(<PlaceSheet place={place} onClose={jest.fn()} />);
  mockCorrectable.mockClear();
  for (let i = 1; i <= 10; i++) await view.rerender(<PlaceSheet place={{ ...place, distance: 900 - i }} onClose={jest.fn()} />);
  expect(mockCorrectable).not.toHaveBeenCalled();

  // Something saved there since then can be.
  mockCorrectable.mockReturnValue([{ placeID: 'p' }]);
  await view.rerender(<PlaceSheet place={{ ...place, memoryCount: 2 }} onClose={jest.fn()} />);
  expect(screen.getByText(strings.place.wrongLocation)).toBeTruthy();

  // And stops being correctable as time passes, with nothing else changing.
  mockCorrectable.mockReturnValue([]);
  await view.rerender(<PlaceSheet place={{ ...place, memoryCount: 2, distance: 800 }} onClose={jest.fn()} />);
  expect(screen.queryByText(strings.place.wrongLocation)).toBeNull();
});
