import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';

import { SuggestionsScreen } from '../SuggestionsScreen';

let mockScreenReader = false;
let mockMoments: { key: string }[] = [];
let mockLookBack: number | null = null;
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/features/hooks', () => ({
  useAppActive: () => true, useAreaName: () => null, useScreenReader: () => mockScreenReader, useData: (read: () => unknown) => read(),
}));
jest.mock('@/features/saving/SaveFlow', () => ({ SaveFlow: () => null }));
jest.mock('@/features/saving/WhenStep', () => ({ WhenStep: () => null }));
jest.mock('../MomentCard', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    MomentCard: ({ onSkip, onNotNow }: { onSkip: () => void; onNotNow: () => void }) => (
      <><Text onPress={onSkip}>card</Text><Text onPress={onNotNow}>later</Text></>
    ),
  };
});
jest.mock('../moments', () => ({ useMoments: () => mockMoments, skippedOftenAt: () => false, skipMoment: () => () => undefined, putOff: () => mockUndoLater }));
const mockUndoLater = jest.fn();
jest.mock('@/services/native/system', () => ({ openPhoneSettings: jest.fn() }));
jest.mock('@/services/app', () => ({
  isScanning: () => false, scan: jest.fn(), suggestions: {},
  settings: { get: (key: string) => (key === 'lookBackFrom' ? mockLookBack : []) },
  photos: { access: async () => 'full' },
}));

async function open() {
  await render(<SuggestionsScreen />);
  await act(async () => undefined);
}

test('asks how far to look back if Photos was allowed in iPhone Settings', async () => {
  mockLookBack = null;
  await open();
  expect(screen.queryByText(strings.suggestions.empty)).toBeNull();
  await act(async () => void fireEvent.press(screen.getByRole('button', { name: strings.suggestions.chooseLookBack })));
  expect(mockPush).toHaveBeenCalledWith('/onboarding?step=photos');
});

test('has nothing to suggest once that was answered', async () => {
  mockLookBack = 0;
  await open();
  expect(screen.getByText(strings.suggestions.empty)).toBeTruthy();
});

test.each([false, true])('keeps Undo past 6 seconds only with VoiceOver on: %s', async (on) => {
  mockScreenReader = on;
  mockLookBack = 0;
  mockMoments = [{ key: 'k' }];
  jest.useFakeTimers();
  await open();
  await act(async () => void fireEvent.press(screen.getByText('card')));
  expect(screen.getByText(strings.suggestions.skipped)).toBeTruthy();
  await act(async () => void jest.advanceTimersByTime(6000));
  expect(screen.queryByText(strings.suggestions.skipped) !== null).toBe(on);
  jest.useRealTimers();
});

test('says where a moment put off went, and can undo it', async () => {
  mockLookBack = 0;
  mockMoments = [{ key: 'k' }];
  await open();
  await act(async () => void fireEvent.press(screen.getByText('later')));
  expect(screen.getByText(strings.suggestions.putOff)).toBeTruthy();
  await act(async () => void fireEvent.press(screen.getByRole('button', { name: strings.common.undo })));
  expect(mockUndoLater).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(strings.suggestions.putOff)).toBeNull();
});
