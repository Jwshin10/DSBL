import { fireEvent, render, screen } from '@testing-library/react-native';

import { approximate } from '@/core/glows';
import { strings } from '@/strings';

import { MapScreen } from '../MapScreen';

const mockMoveTo = jest.fn();
const mockSettings: Record<string, unknown> = {};
let mockPlaces: object[] = [];

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 50, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null }));
jest.mock('@/features/hooks', () => ({
  useData: (read: () => unknown) => read(),
  useFriends: () => ({ configured: false, overview: null }),
  useGate: () => ({ places: mockPlaces, status: 'ready', fix: null }),
  useLocationState: () => ({ permission: 'granted', servicesOn: true, fake: false }),
}));
jest.mock('@/features/useArrivalsBlocked', () => ({ useArrivalsBlocked: () => null }));
jest.mock('@/features/suggestions/moments', () => ({ useMoments: () => [] }));
jest.mock('@/services/app', () => ({
  gate: { getSnapshot: () => ({ places: mockPlaces }), onReturn: () => () => {} },
  refreshArrivals: jest.fn(),
  settings: { get: (key: string) => mockSettings[key] },
}));
jest.mock('@/services/native/location', () => ({ location: {} }));
jest.mock('@/services/native/system', () => ({ developerTools: false, inExpoGo: true, openPhoneSettings: jest.fn() }));
jest.mock('../useLiveMap', () => ({
  useLiveMap: () => ({ map: { current: null }, state: {}, area: 70, moveTo: mockMoveTo, events: {} }),
}));
jest.mock('../MapIcons', () => ({ LiveMap: () => null, MapIcons: () => null, MapTint: () => null }));
jest.mock('../AreaGlows', () => ({ AreaGlows: () => null }));
jest.mock('../AreaSheet', () => ({ AreaSheet: () => null }));
jest.mock('../ArrivalOffer', () => ({ ArrivalOffer: () => null }));
jest.mock('../Fog', () => ({ Fog: () => null }));
jest.mock('../MapFilterSheet', () => ({ MapFilterSheet: () => null }));
jest.mock('../MemoryHints', () => ({ MemoryHints: () => null }));
jest.mock('../Pin', () => ({ Pin: () => null }));
jest.mock('../PlaceSheet', () => ({ PlaceSheet: () => null }));
jest.mock('../Reach', () => ({ Reach: () => null }));
jest.mock('../ReturnOverlay', () => ({ ReturnOverlay: () => null }));
jest.mock('../YouAreHere', () => ({ usePhoneMarker: () => false, YouAreHere: () => null }));

const place = (id: string, latitude: number, friend: object | null = null) => ({
  id, name: id, coordinate: { latitude, longitude: -73.9712 }, friend,
  distance: (latitude - 40) * 100_000, open: false, near: false, memoryCount: 1,
});

beforeEach(() => {
  mockMoveTo.mockClear();
  Object.assign(mockSettings, { mapFilter: 'all', glowFar: false, arrivalOffered: true });
  mockPlaces = [place('Pier', 40.01), place('Library', 40.02)];
});

const tapNearest = async () => fireEvent.press(screen.getByText(strings.map.nearest));

test('tapping the nearest place centres the map on it, the first time', async () => {
  await render(<MapScreen />);
  await tapNearest();
  expect(mockMoveTo).toHaveBeenCalledTimes(1);
  expect(mockMoveTo.mock.calls[0][0]).toMatchObject({ latitude: 40.01, longitude: -73.9712 });
});

test('goes to the place the card names, not one hidden from the map', async () => {
  mockSettings.mapFilter = 'mine';
  mockPlaces = [place('Theirs', 40.01, { username: 'sam' }), place('Library', 40.02)];
  await render(<MapScreen />);
  await tapNearest();
  expect(mockMoveTo.mock.calls[0][0]).toMatchObject({ latitude: 40.02 });
});

test('says no more about where a far place is than the map does', async () => {
  mockSettings.glowFar = true;
  await render(<MapScreen />);
  await tapNearest();
  expect(mockMoveTo.mock.calls[0][0]).toMatchObject(approximate({ latitude: 40.01, longitude: -73.9712 }));
});
