import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';
import { formatDistance } from '@/ui/format';

import { FriendsScreen } from '../FriendsScreen';
import { ProfileScreen } from '../ProfileScreen';

const mockState = {
  configured: true, accountID: 'me', waiting: 0, tooLarge: 0, unsupported: 0, noRoom: 0,
  backup: { on: false, total: 0, waiting: 0, tooLarge: 0, unsupported: 0, noRoom: 0, restoring: 0, removing: 0 },
  overview: {
    username: 'me', avatar: '000000000', friends: [{ id: 'ben', username: 'ben' }],
    incoming: [], outgoing: [], blocked: [], backup: 0,
  },
};
type MockPlace = { id?: string; name?: string | null; memoryCount: number; distance: number; friend: { id: string } | null };
let mockGate = { places: [] as MockPlace[] };
let mockParams: { id?: string } = {};
const mockListeners = new Set<() => void>();
jest.mock('@/services/app', () => ({
  friends: {
    getSnapshot: () => mockState, subscribe: () => () => undefined, refreshOverview: async () => undefined,
    email: async () => null,
    sharedPlaces: () => [{ placeID: 'mine', count: 2, stopping: 0 }],
  },
  gate: {
    getSnapshot: () => mockGate,
    subscribe: (listener: () => void) => (mockListeners.add(listener), () => mockListeners.delete(listener)),
  },
}));
jest.mock('@/services/native/location', () => ({ location: {} }));
jest.mock('expo-router', () => ({
  useRouter: () => ({}), useLocalSearchParams: () => mockParams, Redirect: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const move = (memoryCount: number, distance: number) =>
  act(async () => {
    mockGate = { places: [{ memoryCount, distance, friend: null }] };
    mockListeners.forEach((listener) => listener());
  });

test('typing a friend’s name doesn’t redraw the list', async () => {
  await render(<FriendsScreen />);
  const rows = jest.spyOn(strings.friends, 'openProfile');
  await act(async () => void fireEvent.changeText(screen.getByLabelText(strings.friends.addPlaceholder), 'ann'));
  expect(screen.getByDisplayValue('ann')).toBeTruthy();
  expect(rows).not.toHaveBeenCalled();
});

test('your profile is redrawn when your memories change, not on each new location', async () => {
  await move(2, 10);
  await render(<ProfileScreen />);
  const counted = jest.spyOn(strings.profile, 'yourMemories');
  await move(2, 20);
  expect(counted).not.toHaveBeenCalled();
  await move(3, 20);
  expect(screen.getByText(strings.profile.yourMemories(3, 1))).toBeTruthy();
});

test('a friend’s profile follows the distance without being redrawn whole', async () => {
  mockParams = { id: 'ben' };
  const walk = (distance: number, mine = 'Pier') =>
    act(async () => {
      mockGate = {
        places: [
          { id: 'theirs', name: 'Cafe', memoryCount: 1, distance, friend: { id: 'ben' } },
          { id: 'mine', name: mine, memoryCount: 2, distance, friend: null },
        ],
      };
      mockListeners.forEach((listener) => listener());
    });
  const line = (metres: number) => `${strings.common.memories(1)} · ${strings.map.away(formatDistance(metres))}`;
  await walk(40);
  await render(<ProfileScreen />);
  const redrawn = jest.spyOn(strings.profile, 'showOnMap');
  await walk(60);
  expect(screen.getByText(line(60))).toBeTruthy();
  expect(redrawn).not.toHaveBeenCalled();
  await walk(60, 'Quay');
  expect(screen.getByText('Quay')).toBeTruthy();
  mockParams = {};
});
