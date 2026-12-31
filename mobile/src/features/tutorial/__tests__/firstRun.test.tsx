import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import Home from '@/app/index';
import Onboarding from '@/app/onboarding';
import Tutorial from '@/app/tutorial';
import { strings } from '@/strings';

const mockStore = {
  values: {} as Record<string, unknown>,
  version: 0,
  listeners: new Set<() => void>(),
  set(key: string, value: unknown) {
    mockStore.values = { ...mockStore.values, [key]: value };
    mockStore.version++;
    mockStore.listeners.forEach((tell) => tell());
  },
};
const mockFriends = { configured: false, accountID: null };
jest.mock('@/services/app', () => ({
  settings: {
    get: (key: string) => mockStore.values[key],
    set: (key: string, value: unknown) => mockStore.set(key, value),
  },
  dataChanged: { subscribe: (tell: () => void) => (mockStore.listeners.add(tell), () => mockStore.listeners.delete(tell)) },
  dataVersion: () => mockStore.version,
  friends: { getSnapshot: () => mockFriends, subscribe: () => () => undefined },
  photos: {}, scan: () => undefined, clock: { now: () => 0 }, gate: {}, geocoder: {}, refreshArrivals: () => undefined,
}));
jest.mock('@/services/native/location', () => ({ location: {} }));
jest.mock('@/features/map/MapScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return { MapScreen: () => <Text>the map</Text> };
});
/** Every screen shown, in order, so one that flashes by is noticed too. */
const mockShown: string[] = [];
jest.mock('@/features/tutorial/TutorialScreen', () => {
  const { useEffect } = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  const { useLeaveTutorial } = jest.requireActual('@/features/tutorial/leaveTutorial');
  function TutorialScreen() {
    const leave = useLeaveTutorial();
    useEffect(() => void mockShown.push('tutorial'), []);
    return (
      <>
        <Text onPress={leave}>leave the tutorial</Text>
        <Text onPress={() => (leave(), leave())}>leave twice</Text>
      </>
    );
  }
  return { TutorialScreen };
});

let app: Awaited<ReturnType<typeof renderRouter>>;
const open = async () => {
  app = await renderRouter({
    _layout: () => <Stack />,
    index: Home,
    onboarding: Onboarding,
    tutorial: Tutorial,
    friends: () => <Text>the friends</Text>,
    settings: () => <Text onPress={() => router.push('/tutorial')}>open the tutorial</Text>,
    suggestions: () => <Text>the suggestions</Text>,
  });
};
const press = (name: string) => act(async () => void fireEvent.press(screen.getByRole('button', { name })));
const tap = (text: string) => act(async () => void fireEvent.press(screen.getByText(text)));
const go = (move: () => void) => act(async () => move());
const stack = () => app.getRouterState()!.routes.at(-1)!.state!.routes.map((route) => route.name);

/** From the first page to the end, without Photos. */
async function endOnboarding() {
  for (let page = 0; page < strings.onboarding.pages.length; page++) await press(strings.common.next);
  await press(strings.onboarding.withoutPhotos);
}

beforeEach(() => {
  mockStore.values = { onboarded: false, tutorialDue: false };
  mockShown.length = 0;
  mockFriends.configured = false;
});

test('a new user gets the tutorial after onboarding, once', async () => {
  await open();
  expect(screen).toHavePathname('/onboarding');
  await endOnboarding();
  expect(screen).toHavePathname('/tutorial');
  expect(stack()).toEqual(['tutorial']);
  await tap('leave the tutorial');
  expect(screen).toHavePathname('/');
  expect(screen.getByText('the map')).toBeTruthy();
  expect(mockStore.values).toMatchObject({ onboarded: true, tutorialDue: false });

  await app.unmount();
  await open();
  expect(screen).toHavePathname('/');
  expect(mockShown).toEqual(['tutorial']);
});

test('someone who already used the app goes straight to the map', async () => {
  mockStore.values.onboarded = true;
  await open();
  expect(screen.getByText('the map')).toBeTruthy();
  expect(mockShown).toEqual([]);
});

test('closing the app halfway shows the tutorial again next time', async () => {
  await open();
  await endOnboarding();
  await app.unmount();
  await open();
  expect(screen).toHavePathname('/tutorial');
});

test('opened from Settings, it goes back there', async () => {
  mockStore.values.onboarded = true;
  await open();
  await go(() => router.push('/settings'));
  await tap('open the tutorial');
  expect(screen).toHavePathname('/tutorial');
  await tap('leave the tutorial');
  expect(screen).toHavePathname('/settings');
  expect(stack()).toEqual(['index', 'settings']);
  expect(mockStore.values.tutorialDue).toBe(false);
});

test('a double tap leaves once', async () => {
  mockStore.values.onboarded = true;
  await open();
  await go(() => router.push('/settings'));
  await tap('open the tutorial');
  await tap('leave twice');
  expect(stack()).toEqual(['index', 'settings']);
});

test('after “Add friends”, the tutorial waits until they come back', async () => {
  mockFriends.configured = true;
  await open();
  await endOnboarding();
  await press(strings.friends.onboardingYes);
  expect(screen).toHavePathname('/friends');
  expect(stack()).toEqual(['index', 'friends']);
  expect(mockShown).toEqual([]);
  // Something else changing meanwhile, such as signing in, must not bring it up either.
  await act(async () => mockStore.set('lastScanAt', 1));
  expect(screen).toHavePathname('/friends');

  await go(() => router.back());
  expect(screen).toHavePathname('/tutorial');
  await tap('leave the tutorial');
  expect(screen).toHavePathname('/');
  expect(stack()).toEqual(['index']);
  expect(mockShown).toEqual(['tutorial']);
});

test('saying no to friends goes on to the tutorial', async () => {
  mockFriends.configured = true;
  await open();
  await endOnboarding();
  await press(strings.friends.onboardingNo);
  expect(screen).toHavePathname('/tutorial');
});

test('choosing photos later, from Suggestions, does not bring it up', async () => {
  mockStore.values.onboarded = true;
  await open();
  await go(() => router.push('/suggestions'));
  await go(() => router.push('/onboarding?step=photos'));
  await press(strings.onboarding.start);
  expect(screen).toHavePathname('/suggestions');
  expect(mockStore.values.tutorialDue).toBe(false);
  await go(() => router.back());
  expect(screen.getByText('the map')).toBeTruthy();
  expect(mockShown).toEqual([]);
});
