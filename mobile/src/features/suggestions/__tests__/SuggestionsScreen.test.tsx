import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';

import { SuggestionsScreen } from '../SuggestionsScreen';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/features/saving/SaveFlow', () => ({ SaveFlow: () => null }));
jest.mock('@/features/saving/WhenStep', () => ({ WhenStep: () => null }));
jest.mock('@/features/saving/drafts', () => ({ draftFromAsset: () => ({}) }));
jest.mock('@/services/native/system', () => ({ openPhoneSettings: jest.fn() }));
jest.mock('../MomentCard', () => ({ MomentCard: () => null }));
jest.mock('../moments', () => ({ useMoments: () => [], skippedOftenAt: () => false }));
jest.mock('@/features/hooks', () => ({
  useAppActive: () => true,
  useAreaName: () => null,
  useData: (read: () => unknown) => read(),
}));
let mockAccess = 'full';
const mockSet = jest.fn();
const mockScan = jest.fn();
jest.mock('@/services/app', () => ({
  clock: { now: () => 100 * 86_400_000 },
  isScanning: () => false,
  photos: { access: async () => mockAccess, requestAccess: async () => 'denied' },
  scan: () => mockScan(),
  settings: { get: (key: string) => (key === 'skippedAt' ? [] : null), set: (...args: unknown[]) => mockSet(...args) },
  suggestions: {},
}));

beforeEach(() => jest.clearAllMocks());

const open = async () => {
  await render(<SuggestionsScreen />);
  await act(async () => undefined);
};

test('asks how far back to look when access was given in iPhone Settings', async () => {
  mockAccess = 'full';
  await open();
  await fireEvent.press(screen.getByRole('button', { name: strings.onboarding.lookBack.month }));
  expect(mockSet).toHaveBeenCalledWith('lookBackFrom', 70 * 86_400_000);
  expect(mockScan).toHaveBeenCalled();
});

test('does not go on to the look-back choice when Photos is refused', async () => {
  mockAccess = 'undetermined';
  await open();
  await fireEvent.press(screen.getByRole('button', { name: strings.onboarding.allowPhotos }));
  expect(mockPush).not.toHaveBeenCalled();
  expect(screen.getByText(strings.suggestions.deniedTitle)).toBeTruthy();
});
