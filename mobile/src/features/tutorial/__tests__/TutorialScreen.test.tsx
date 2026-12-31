import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { tutorialSteps } from '@/core/tutorial';
import { strings } from '@/strings';

import { TutorialScreen } from '../TutorialScreen';

let mockConfigured = true;
const mockLeave = jest.fn();
jest.mock('@/features/hooks', () => ({ useFriends: () => ({ configured: mockConfigured }) }));
jest.mock('../leaveTutorial', () => ({ useLeaveTutorial: () => mockLeave }));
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

const s = strings.tutorial;
const press = (name: string) => act(async () => void fireEvent.press(screen.getByRole('button', { name })));
const titleIs = (id: keyof typeof s.steps) => expect(screen.getByRole('header')).toHaveTextContent(s.steps[id].title);

beforeEach(() => {
  mockConfigured = true;
  mockLeave.mockClear();
});

test.each([true, false])('Next goes through every step to the end, with friends: %s', async (friends) => {
  mockConfigured = friends;
  await render(<TutorialScreen />);
  const steps = tutorialSteps(friends);
  for (const [i, step] of steps.entries()) {
    titleIs(step.id);
    expect(screen.getByText(s.pages[step.page])).toBeTruthy();
    expect(screen.getByLabelText(s.progress(i + 1, steps.length))).toBeTruthy();
    expect(mockLeave).not.toHaveBeenCalled();
    await press(i === 0 ? s.start : i === steps.length - 1 ? strings.common.done : strings.common.next);
  }
  expect(mockLeave).toHaveBeenCalledTimes(1);
});

test('every step but the last can be skipped', async () => {
  await render(<TutorialScreen />);
  const steps = tutorialSteps(true);
  for (let i = 0; i < steps.length - 1; i++) {
    await press(s.skip);
    expect(mockLeave).toHaveBeenCalledTimes(i + 1);
    await press(i === 0 ? s.start : strings.common.next);
  }
  expect(screen.queryByRole('button', { name: s.skip })).toBeNull();
});

test('Back returns to the step before, and the first step has none', async () => {
  await render(<TutorialScreen />);
  expect(screen.queryByRole('button', { name: s.back })).toBeNull();
  await press(s.start);
  await press(strings.common.next);
  titleIs('rings');
  await press(s.back);
  titleIs('pins');
});

test('only the buttons of the tour itself can be pressed or read out', async () => {
  await render(<TutorialScreen />);
  await press(s.start);
  const names = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
  expect(names).toEqual([s.skip, s.back, strings.common.next]);
});

test('VoiceOver hears each new step, but not the first one twice', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
  await render(<TutorialScreen />);
  expect(say).not.toHaveBeenCalled();
  await press(s.start);
  expect(say.mock.calls).toEqual([[`${s.steps.pins.title}. ${s.steps.pins.body}`]]);
});

test('every button the words name is called that in the app', () => {
  const { tutorial, ...rest } = strings;
  const known = new Set<string>();
  const collect = (value: unknown): void => {
    if (typeof value === 'string') known.add(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(collect);
  };
  collect(rest);
  // Adds how many are picked. On another page: Settings, where the button is called this too.
  known.add(strings.suggestions.save(0)).add(tutorial.title);
  const named = Object.values(tutorial.steps).flatMap(({ body }) =>
    [...(typeof body === 'string' ? body : body('', '')).matchAll(/“([^”]+)”/g)].map((m) => m[1]!));
  expect(named.length).toBeGreaterThan(10);
  expect(named.filter((name) => !known.has(name))).toEqual([]);
});
