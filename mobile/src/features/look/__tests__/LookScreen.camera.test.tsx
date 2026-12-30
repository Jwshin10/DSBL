import { fireEvent, render, screen } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';
import { openPhoneSettings } from '@/services/native/system';
import { strings } from '@/strings';

import { LookScreen } from '../LookScreen';

const mockNote: OpenMemory = {
  id: 'm', placeID: 'p', kind: 'note', capturedAt: 0, timeZoneID: 'UTC', heading: null,
  note: 'hello', mediaUri: null, thumbnailUri: null, from: null, doodle: null,
};
let mockMemories: OpenMemory[] = [];
let mockCamera = { granted: false, canAskAgain: false };
let mockPreferGallery = false;
let mockScreenReader = false;
let mockActive = true;
const mockRead = jest.fn();

jest.mock('expo-camera', () => ({ useCameraPermissions: () => [mockCamera, jest.fn(), mockRead] }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/features/hooks', () => ({
  useAppActive: () => mockActive,
  useData: () => mockPreferGallery,
  useGate: () => ({ places: [], fix: null }),
  useScreenReader: () => mockScreenReader,
}));
jest.mock('@/services/app', () => ({ clock: { now: () => 0 }, loadFriendPlace: jest.fn(), settings: {} }));
jest.mock('@/services/native/aim', () => ({ aimAvailable: async () => true }));
jest.mock('@/services/native/system', () => ({ openPhoneSettings: jest.fn() }));
jest.mock('../useOpenMemories', () => ({ useOpenMemories: () => mockMemories }));
jest.mock('../MemoryActions', () => ({ MemoryActions: () => null }));
jest.mock('../CameraCards', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { CameraCards: () => <Text>camera view</Text> };
});

beforeEach(() => {
  mockMemories = [mockNote];
  mockCamera = { granted: false, canAskAgain: false };
  mockPreferGallery = false;
  mockScreenReader = false;
  mockActive = true;
  jest.clearAllMocks();
});

test.each([['over a memory', [mockNote]], ['with nothing open', []]])(
  'a refused camera is explained %s, with the way to Settings',
  async (_, memories) => {
    mockMemories = memories;
    await render(<LookScreen />);
    expect(screen.getByText(strings.look.cameraOff)).toBeTruthy();
    await fireEvent.press(screen.getByText(strings.common.openSettings));
    expect(openPhoneSettings).toHaveBeenCalled();
  },
);

test.each([
  ['the gallery is preferred', () => (mockPreferGallery = true)],
  ['VoiceOver is on', () => (mockScreenReader = true)],
  ['the camera is allowed', () => (mockCamera = { granted: true, canAskAgain: true })],
])('nothing is said when %s', async (_, arrange) => {
  arrange();
  await render(<LookScreen />);
  expect(screen.queryByText(strings.look.cameraOff)).toBeNull();
});

test('coming back with the camera turned on brings the camera view', async () => {
  const view = await render(<LookScreen />);
  mockActive = false;
  await view.rerender(<LookScreen />);
  mockRead.mockClear();
  mockActive = true;
  mockCamera = { granted: true, canAskAgain: true };
  await view.rerender(<LookScreen />);
  expect(mockRead).toHaveBeenCalled();
  expect(await screen.findByText('camera view')).toBeTruthy();
});
