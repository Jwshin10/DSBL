import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { SettingsScreen } from '../SettingsScreen';

const mockPush = jest.fn();
const mockSet = jest.fn();
const mockSettings: Record<string, unknown> = { appearance: 'auto', mapFilter: 'all', lookBackFrom: null };
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-camera', () => {
  const ask = async () => ({ granted: true, status: 'granted' });
  return { Camera: { getCameraPermissionsAsync: ask, getMicrophonePermissionsAsync: ask } };
});
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: async () => ({ granted: true, status: 'granted' }),
}));
jest.mock('@/features/hooks', () => ({
  useAppActive: () => true,
  useData: (read: () => unknown) => read(),
  useFriends: () => ({ configured: false }),
  useLocationState: () => ({ permission: 'granted', precise: true, background: false }),
  useOwnMemoryCount: () => 0,
}));
jest.mock('@/features/friends/backup', () => ({}));
jest.mock('@/features/map/ArrivalOffer', () => ({}));
jest.mock('@/features/map/MapFilterSheet', () => ({ MapFilterSheet: () => null }));
jest.mock('@/services/app', () => ({
  settings: { get: (key: string) => mockSettings[key] ?? null, set: (...args: unknown[]) => mockSet(...args) },
  ignored: { all: () => [] },
  photos: { access: async () => 'full' },
  storageUsed: () => 0,
}));
jest.mock('@/services/native/location', () => ({ location: {} }));
jest.mock('@/services/native/system', () => ({ developerTools: false, inExpoGo: true }));

test('Tutorial opens the tutorial and changes no settings', async () => {
  await render(<SettingsScreen />);
  await act(async () => void fireEvent.press(screen.getByRole('button', { name: 'Tutorial' })));
  expect(mockPush.mock.calls).toEqual([['/tutorial']]);
  expect(mockSet).not.toHaveBeenCalled();
});
