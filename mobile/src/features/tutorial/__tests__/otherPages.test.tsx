import { render, screen } from '@testing-library/react-native';

import { tutorialSteps, type TutorialPage } from '@/core/tutorial';
import { strings } from '@/strings';
import { formatToGo } from '@/ui/format';

import { Cover } from '../Cover';
import { FriendsPage } from '../pages/FriendsPage';
import { LookPage } from '../pages/LookPage';
import { MemoryPage } from '../pages/MemoryPage';
import { ProfilePage } from '../pages/ProfilePage';
import { SettingsPage } from '../pages/SettingsPage';
import { SuggestionsPage } from '../pages/SuggestionsPage';
import { Stage } from '../Stage';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { out: () => undefined },
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ get: () => value, set: () => undefined }),
    withTiming: () => 0,
  };
});

const hidden = { includeHiddenElements: true };
const drawn = {
  look: LookPage, memory: MemoryPage, suggestions: SuggestionsPage, friends: FriendsPage, profile: ProfilePage,
  settings: SettingsPage,
} satisfies Partial<Record<TutorialPage, unknown>>;
const names = Object.keys(drawn) as (keyof typeof drawn)[];

async function show(name: keyof typeof drawn, friends: boolean) {
  const Page = drawn[name];
  const steps = tutorialSteps(friends).filter((step) => step.page === name);
  if (steps.length > 0) await render(<Stage spot={steps[0]!.id} onPressSpot={() => {}}><Page friends={friends} /></Stage>);
  return steps;
}

describe.each([true, false])('with friends: %s', (friends) => {
  test.each(names)('every step on %s has its part of the page', async (name) => {
    for (const { id } of await show(name, friends)) expect(screen.getByTestId(`spot-${id}`, hidden)).toBeTruthy();
  });
});

test('there is no backup in Settings without a server', async () => {
  await show('settings', false);
  expect(screen.queryByTestId('spot-backup', hidden)).toBeNull();
  expect(screen.queryByText(strings.settings.backup, hidden)).toBeNull();
});

test('a friend’s light only shows with friends, and a locked one says how much closer to go', async () => {
  await show('look', false);
  expect(screen.queryByText(strings.tutorial.sample.friend, hidden)).toBeNull();
  expect(screen.getByText(strings.look.closer(formatToGo(40)), hidden)).toBeTruthy();
  await show('look', true);
  expect(screen.getByText(strings.tutorial.sample.friend, hidden)).toBeTruthy();
});

test('the first and the last step have a picture of their own', async () => {
  await render(<Cover page="welcome" />);
  const welcome = JSON.stringify(screen.toJSON());
  await render(<Cover page="finish" />);
  expect(JSON.stringify(screen.toJSON())).not.toBe(welcome);
});
