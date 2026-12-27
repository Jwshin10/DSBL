import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { FriendsState } from '@/services/friends';
import { strings } from '@/strings';

import { SaveFlow } from '../../saving/SaveFlow';
import type { Draft } from '../../saving/drafts';
import { MapFilterSheet } from '../../map/MapFilterSheet';
import { FriendsScreen } from '../FriendsScreen';
import { NearbyScreen } from '../NearbyScreen';

const ANA = { id: 'ana', username: 'ana' };
const BEN = { id: 'ben', username: 'ben' };
const s = strings.friends;

const mockFriends = {
  state: null as unknown as FriendsState,
  sendCode: jest.fn(async () => 'sent'),
  verifyCode: jest.fn(async () => false),
  setUsername: jest.fn(async () => 'taken'),
  requestFriend: jest.fn(async () => 'sent'),
  answerFriend: jest.fn(async () => undefined),
  refreshOverview: jest.fn(async () => undefined),
  nearby: jest.fn(async () => [BEN]),
  stopNearby: jest.fn(async () => undefined),
  subscribe: () => () => undefined,
  getSnapshot: () => mockFriends.state,
};
const mockSet = jest.fn();
const mockShare = jest.fn();
const mockSave = jest.fn(async () => ({ memoryID: 'm1', placeID: 'p1' }));
jest.mock('@/services/app', () => ({
  get friends() { return mockFriends; },
  shareMemory: (...args: unknown[]) => mockShare(...args),
  settings: { get: () => 'all', set: (...args: unknown[]) => mockSet(...args) },
  dataChanged: { subscribe: () => () => undefined },
  dataVersion: () => 0,
  clock: { now: () => 1_750_000_000_000 },
  gate: { getSnapshot: () => ({ places: [] }), subscribe: () => () => undefined },
  geocoder: {}, suggestions: {}, refreshArrivals: () => undefined,
}));
jest.mock('@/services/native/location', () => ({
  location: {
    getSnapshot: () => ({ permission: 'granted' }), subscribe: () => () => undefined,
    currentFix: () => ({ latitude: 51, longitude: 0, accuracy: 5, timestamp: 0 }),
  },
}));
jest.mock('../../saving/drafts', () => ({
  needsPlace: () => false, needsDate: () => false, previewUri: () => null, saveDraft: () => mockSave(),
}));
jest.mock('../../saving/Sealed', () => ({ Sealed: () => null }));
jest.mock('../../saving/WhereStep', () => ({ WhereStep: () => null }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), Redirect: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const signedIn = (over: object = {}): FriendsState => ({
  configured: true, accountID: 'me', waiting: 0, tooLarge: 0,
  overview: { username: 'me', friends: [], incoming: [], outgoing: [], blocked: [], ...over },
});
const press = (name: string) => act(async () => void fireEvent.press(screen.getByRole('button', { name })));
const type = (label: string, text: string) => act(async () => void fireEvent.changeText(screen.getByLabelText(label), text));

beforeEach(() => {
  jest.clearAllMocks();
  // Jest has no phone to say the app is on screen.
  AppState.currentState = 'active';
});

describe('friends screen', () => {
  test('says so when there is no server', async () => {
    mockFriends.state = { ...signedIn(), configured: false };
    await render(<FriendsScreen />);
    expect(screen.getByText(s.unavailableTitle)).toBeTruthy();
  });

  test('signs in with a code and says when it is wrong', async () => {
    mockFriends.state = { ...signedIn(), accountID: null, overview: null };
    await render(<FriendsScreen />);
    await type(s.email, ' me@example.com ');
    await press(s.sendCode);
    expect(mockFriends.sendCode).toHaveBeenCalledWith('me@example.com');
    await type(s.code, '123 456');
    await press(s.signIn);
    expect(mockFriends.verifyCode).toHaveBeenCalledWith('me@example.com', '123456');
    expect(screen.getByText(s.wrongCode)).toBeTruthy();
  });

  test('asks for a username first', async () => {
    mockFriends.state = signedIn({ username: null });
    await render(<FriendsScreen />);
    await type(s.username, '@Sam_1');
    await press(strings.common.save);
    expect(mockFriends.setUsername).toHaveBeenCalledWith('sam_1');
    expect(screen.getByText(s.taken)).toBeTruthy();
  });

  test('adds, answers and lists people', async () => {
    mockFriends.state = signedIn({ friends: [ANA], incoming: [BEN] });
    await render(<FriendsScreen />);
    expect(screen.getByText('ana')).toBeTruthy();
    await press(s.accept);
    expect(mockFriends.answerFriend).toHaveBeenCalledWith('ben', true);
    await type(s.addPlaceholder, 'Cat');
    await press(s.ask);
    expect(mockFriends.requestFriend).toHaveBeenCalledWith('cat');
    expect(screen.getByText(s.results.sent)).toBeTruthy();
    await press(s.nearby);
    expect(mockPush).toHaveBeenCalledWith('/nearby');
  });
});

test('nearby lists people, adds them, and stops when it closes', async () => {
  mockFriends.state = signedIn();
  await render(<NearbyScreen />);
  await act(async () => undefined);
  expect(screen.getByText('ben')).toBeTruthy();
  await press(s.add);
  expect(mockFriends.requestFriend).toHaveBeenCalledWith('ben');
  await screen.unmount();
  await act(async () => undefined);
  expect(mockFriends.stopNearby).toHaveBeenCalled();
});

test('the map offers four choices', async () => {
  const close = jest.fn();
  await render(<MapFilterSheet visible onClose={close} />);
  for (const label of Object.values(strings.map.filters)) expect(screen.getByRole('button', { name: label })).toBeTruthy();
  await press(strings.map.filters.friends);
  expect(mockSet).toHaveBeenCalledWith('mapFilter', 'friends');
  expect(close).toHaveBeenCalled();
});

describe('saving', () => {
  const drafts = [{ key: 'a', kind: 'note' }] as Draft[];
  const start = () => render(<SaveFlow inline drafts={drafts} onFinish={() => undefined} onCancel={() => undefined} />);

  test('asks who to share with before saving', async () => {
    mockFriends.state = signedIn({ friends: [ANA, BEN] });
    await start();
    expect(mockSave).not.toHaveBeenCalled();
    await press('ben');
    await press(strings.share.save(1));
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockShare).toHaveBeenCalledWith('m1', ['ben']);
  });

  test('keeps it private if nobody is chosen', async () => {
    mockFriends.state = signedIn({ friends: [ANA] });
    await start();
    await press(strings.share.justMe);
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockShare).not.toHaveBeenCalled();
  });

  test('doesn’t ask people without friends', async () => {
    mockFriends.state = { configured: true, accountID: null, overview: null, waiting: 0, tooLarge: 0 };
    await start();
    await act(async () => undefined);
    expect(mockSave).toHaveBeenCalledTimes(1);
  });
});
