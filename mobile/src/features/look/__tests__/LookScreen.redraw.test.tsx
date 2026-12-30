import { fireEvent, render, screen } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';

import { LookScreen } from '../LookScreen';

const DAY = 86_400_000;
let mockNow = 10 * DAY;
let mockGallery = true;
const mockDrawn = jest.fn();
const mockReadCamera = jest.fn();
const mockMemories: OpenMemory[] = [{
  id: 'm', placeID: 'p', kind: 'note', capturedAt: 7.5 * DAY, timeZoneID: 'UTC', heading: null,
  note: 'hello', mediaUri: null, thumbnailUri: null, from: null, doodle: null,
}];

jest.mock('expo-camera', () => ({ useCameraPermissions: () => [{ granted: true }, jest.fn(), mockReadCamera] }));
jest.mock('@/services/native/system', () => ({ openPhoneSettings: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn() }) }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/features/hooks', () => ({
  useAppActive: () => true,
  useData: () => mockGallery,
  useGate: () => ({ places: [], fix: null }),
  useScreenReader: () => false,
}));
jest.mock('@/services/app', () => ({ clock: { now: () => mockNow }, loadFriendPlace: jest.fn(), settings: {} }));
jest.mock('@/services/native/aim', () => ({ aimAvailable: async () => true }));
jest.mock('@/ui', () => ({
  darkTheme: {}, space: {}, Button: () => null, Message: () => null, RoundButton: () => null,
  Screen: () => null, T: () => null,
}));
jest.mock('../useOpenMemories', () => ({ useOpenMemories: () => mockMemories }));
jest.mock('../MemoryActions', () => ({ MemoryActions: () => null }));
jest.mock('../MemoryPage', () => ({
  MemoryPage: () => {
    mockDrawn();
    return null;
  },
}));
jest.mock('../CameraCards', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CameraCards: ({ memories, onOpen }: { memories: OpenMemory[]; onOpen: (m: OpenMemory) => void }) => (
      <Text onPress={() => onOpen(memories[0]!)}>open</Text>
    ),
  };
});

async function walk(view: Awaited<ReturnType<typeof render>>) {
  mockDrawn.mockClear();
  for (let i = 0; i < 10; i++) await view.rerender(<LookScreen />);
}

test.each([['the gallery', true], ['a memory brought forward', false]])(
  'walking does not redraw %s, but a day passing does',
  async (_, gallery) => {
    mockNow = 10 * DAY;
    mockGallery = gallery;
    const view = await render(<LookScreen />);
    if (!gallery) await fireEvent.press(await screen.findByText('open'));
    expect(mockDrawn).toHaveBeenCalled();

    await walk(view);
    expect(mockDrawn).not.toHaveBeenCalled();

    // "2 days ago" becomes "3 days ago".
    mockNow += DAY;
    await view.rerender(<LookScreen />);
    expect(mockDrawn).toHaveBeenCalled();
  },
);
