import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { approximate } from '@/core/glows';
import { project } from '@/core/mapFrame';
import { strings } from '@/strings';

import { MapScreen } from '../MapScreen';

const mockMoveTo = jest.fn();
const mockSettings: Record<string, unknown> = {};
let mockPlaces: object[] = [];
/** What the map, the glows and the two sheets were last given. */
const mockGiven: {
  tap?: (event: object) => void;
  openArea?: (ids: string[]) => void;
  area?: { id: string }[];
  selected?: { id: string } | null;
} = {};
let mockFix: object | null = null;

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 50, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-maps', () => ({ __esModule: true, default: () => null }));
jest.mock('@/features/hooks', () => ({
  useData: (read: () => unknown) => read(),
  useFriends: () => ({ configured: false, overview: null }),
  useGate: () => ({ places: mockPlaces, status: 'ready', fix: mockFix }),
  useLocationState: () => ({ permission: 'granted', servicesOn: true, fake: false }),
}));
jest.mock('@/features/suggestions/moments', () => ({ useMoments: () => [] }));
jest.mock('@/services/app', () => ({
  gate: { getSnapshot: () => ({ places: mockPlaces }), onReturn: () => () => {} },
  refreshArrivals: jest.fn(),
  settings: { get: (key: string) => mockSettings[key] },
}));
jest.mock('@/services/native/location', () => ({ location: {} }));
jest.mock('@/services/native/system', () => ({ developerTools: false, inExpoGo: true, openPhoneSettings: jest.fn() }));
jest.mock('../useLiveMap', () => ({
  useLiveMap: () => ({
    map: { current: null },
    // The whole world across 100 million points, centred on the places.
    state: { frame: { get: () => ({ x: 0.2945, y: 0.38, scale: 1e8, left: 200, top: 400 }) } },
    area: 70, moveTo: mockMoveTo, events: {},
  }),
}));
jest.mock('../MapIcons', () => ({
  LiveMap: ({ onPress }: { onPress: (event: object) => void }) => {
    mockGiven.tap = onPress;
    return null;
  },
  MapIcons: ({ children }: { children: React.ReactNode }) => children,
  MapTint: () => null,
}));
jest.mock('../AreaGlows', () => ({
  AreaGlows: ({ onPress }: { onPress: (ids: string[]) => void }) => {
    mockGiven.openArea = onPress;
    return null;
  },
}));
jest.mock('../AreaSheet', () => ({
  AreaSheet: ({ places }: { places: { id: string }[] }) => {
    mockGiven.area = places;
    return null;
  },
}));
jest.mock('../ArrivalOffer', () => ({ ArrivalOffer: () => null }));
jest.mock('../Fog', () => ({ Fog: () => null }));
jest.mock('../MapFilterSheet', () => ({ MapFilterSheet: () => null }));
jest.mock('../MemoryHints', () => ({ MemoryHints: () => null }));
jest.mock('../Pin', () => ({ Pin: () => null }));
jest.mock('../PlaceSheet', () => ({
  PlaceSheet: ({ place }: { place: { id: string } | null }) => {
    mockGiven.selected = place;
    return null;
  },
}));
jest.mock('../Reach', () => ({ Reach: () => null }));
jest.mock('../ReturnOverlay', () => ({ ReturnOverlay: () => null }));
jest.mock('../YouAreHere', () => ({ usePhoneMarker: () => false, YouAreHere: () => null }));

const place = (id: string, latitude: number, friend: object | null = null) => ({
  id, name: id, coordinate: { latitude, longitude: -73.9712 }, friend,
  distance: (latitude - 40) * 100_000, open: false, near: false, memoryCount: 1,
});

beforeEach(() => {
  mockMoveTo.mockClear();
  mockFix = null;
  Object.assign(mockSettings, { mapFilter: 'all', glowFar: false, arrivalOffered: true });
  mockPlaces = [place('Pier', 40.01), place('Library', 40.02)];
});

const tapNearest = async () => fireEvent.press(screen.getByText(strings.map.nearest));

// The first render in this file is slow when the whole suite runs at once.
test('tapping the nearest place centres the map on it, the first time', async () => {
  await render(<MapScreen />);
  await tapNearest();
  expect(mockMoveTo).toHaveBeenCalledTimes(1);
  expect(mockMoveTo.mock.calls[0][0]).toMatchObject({ latitude: 40.01, longitude: -73.9712 });
}, 20_000);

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

test('the list behind a glow closes once its places are in sight, and stays closed', async () => {
  mockSettings.glowFar = true;
  const far = mockPlaces;
  const { rerender } = await render(<MapScreen />);
  await act(async () => mockGiven.openArea!(['Pier', 'Library']));
  expect(mockGiven.area).toHaveLength(2);

  mockPlaces = far.map((p) => ({ ...p, near: true }));
  await rerender(<MapScreen />);
  expect(mockGiven.area).toHaveLength(0);
  mockPlaces = far.map((p) => ({ ...p }));
  await rerender(<MapScreen />);
  expect(mockGiven.area).toHaveLength(0);
});

test('a glow under your own dot can still be tapped', async () => {
  mockSettings.glowFar = true;
  mockPlaces = [place('Pier', 40.01)];
  const at = approximate({ latitude: 40.01, longitude: -73.9712 });
  mockFix = { ...at, accuracy: 5, timestamp: 0 };
  await render(<MapScreen />);
  const { x, y } = project(at);
  const position = { x: 200 + (x - 0.2945) * 1e8, y: 400 + (y - 0.38) * 1e8 };
  await act(async () => mockGiven.tap!({ nativeEvent: { position, coordinate: at } }));
  expect(mockGiven.selected?.id).toBe('Pier');
});
