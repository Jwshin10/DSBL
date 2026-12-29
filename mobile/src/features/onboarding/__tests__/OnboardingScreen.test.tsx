import { fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';

import { OnboardingScreen } from '../OnboardingScreen';

const mockRouter = { canGoBack: () => false, back: jest.fn(), replace: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/services/app', () => ({
  clock: { now: () => 0 },
  friends: { getSnapshot: () => ({ configured: true, accountID: null }) },
  photos: { requestAccess: async () => 'denied' },
  scan: jest.fn(),
  settings: { set: jest.fn() },
}));

test('opens Friends once however often the button is tapped', async () => {
  await render(<OnboardingScreen />);
  for (let page = 0; page < strings.onboarding.pages.length; page++) {
    await fireEvent.press(screen.getByRole('button', { name: strings.common.next }));
  }
  await fireEvent.press(screen.getByRole('button', { name: strings.onboarding.withoutPhotos }));
  const yes = screen.getByRole('button', { name: strings.friends.onboardingYes });
  await fireEvent.press(yes);
  await fireEvent.press(yes);
  expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  expect(mockRouter.push.mock.calls).toEqual([['/friends']]);
});
