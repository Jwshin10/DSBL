import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { tutorialSteps } from '@/core/tutorial';
import { strings } from '@/strings';

import { TutorialScreen } from '../TutorialScreen';

const mockDrawn = jest.fn();
jest.mock('@/features/hooks', () => ({ useFriends: () => ({ configured: true }) }));
jest.mock('../leaveTutorial', () => ({ useLeaveTutorial: () => () => undefined }));
jest.mock('../Cover', () => ({ Cover: () => null }));
jest.mock('../pages', () => {
  const page = (name: string) => () => {
    mockDrawn(name);
    return null;
  };
  return { pages: new Proxy({}, { get: (made: Record<string, unknown>, name: string) => (made[name] ??= page(name)) }) };
});
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { out: () => undefined, cubic: undefined },
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ get: () => value, set: () => undefined }),
    withTiming: (to: number) => to,
  };
});

test('a page is drawn once, however many steps it has', async () => {
  await render(<TutorialScreen />);
  const steps = tutorialSteps(true);
  for (let i = 0; i < steps.length - 1; i++) {
    await act(async () => void fireEvent.press(screen.getByRole('button', { name: i === 0 ? strings.tutorial.start : strings.common.next })));
  }
  const inOrder = [...new Set(steps.map((step) => step.page))].slice(1, -1);
  expect(mockDrawn.mock.calls.map(([name]) => name)).toEqual(inOrder);
});
