import { render, screen } from '@testing-library/react-native';

import { tutorialSteps } from '@/core/tutorial';
import { strings } from '@/strings';

import { pages } from '../pages';
import { Stage } from '../Stage';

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

const mine = ['map', 'add', 'capture', 'saved', 'editor', 'place'] as const;
const hidden = { includeHiddenElements: true };

describe.each([true, false])('with friends: %s', (friends) => {
  test.each(mine)('the %s page has every part its steps are about', async (page) => {
    const Page = pages[page];
    const steps = tutorialSteps(friends).filter((step) => step.page === page);
    expect(steps.length).toBeGreaterThan(0);
    await render(<Stage spot={steps[0]!.id} onPressSpot={() => {}}><Page friends={friends} /></Stage>);
    for (const { id } of steps) expect(screen.getByTestId(`spot-${id}`, hidden)).toBeTruthy();
    if (!friends) expect(screen.queryByLabelText(strings.map.friends, hidden)).toBeNull();
  });
});

test('the map shows the friends button when there are friends', async () => {
  const Page = pages.map;
  await render(<Stage spot="top" onPressSpot={() => {}}><Page friends /></Stage>);
  expect(screen.getByLabelText(strings.map.friends, hidden)).toBeTruthy();
});
