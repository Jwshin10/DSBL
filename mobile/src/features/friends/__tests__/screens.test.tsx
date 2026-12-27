import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, AppState } from 'react-native';

import type { BackupState, FriendsState } from '@/services/friends';
import { strings } from '@/strings';

import { SaveFlow } from '../../saving/SaveFlow';
import type { Draft } from '../../saving/drafts';
import { MapFilterSheet } from '../../map/MapFilterSheet';
import { backupStatus } from '../backup';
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
const mockSetBackup = jest.fn();
const mockSave = jest.fn(async () => ({ memoryID: 'm1', placeID: 'p1' }));
jest.mock('@/services/app', () => ({
  get friends() { return mockFriends; },
  setBackup: (on: boolean) => mockSetBackup(on),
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

const OFF: BackupState = { on: false, total: 0, waiting: 0, tooLarge: 0, restoring: 0, removing: 0 };
const signedIn = (over: object = {}): FriendsState => ({
  configured: true, accountID: 'me', waiting: 0, tooLarge: 0, backup: OFF,
  overview: { username: 'me', friends: [], incoming: [], outgoing: [], blocked: [], backup: 0, ...over },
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

test('a new phone offers the backup, and asks before turning it on', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockFriends.state = signedIn({ backup: 12 });
  await render(<FriendsScreen />);
  expect(screen.getByText('12 memories in your backup')).toBeTruthy();
  await press(strings.settings.restore);
  expect(mockSetBackup).not.toHaveBeenCalled();
  alert.mock.calls[0]![2]![1]!.onPress!();
  expect(mockSetBackup).toHaveBeenCalledWith(true);
});

test('says how far the backup is', () => {
  const on = { ...OFF, on: true, total: 10 };
  expect(backupStatus(on, 0)).toEqual(['10 memories backed up.']);
  expect(backupStatus({ ...on, waiting: 7, tooLarge: 1 }, 0)[0]).toMatch(/^2 of 10 backed up/);
  expect(backupStatus({ ...on, restoring: 3 }, 0)[0]).toMatch(/^3 memories still to come back/);
  expect(backupStatus({ ...OFF, removing: 2 }, 5)[0]).toMatch(/^2 copies still to be removed/);
  expect(backupStatus(OFF, 0)).toEqual([]);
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
    mockFriends.state = { configured: true, accountID: null, overview: null, waiting: 0, tooLarge: 0, backup: OFF };
    await start();
    await act(async () => undefined);
    expect(mockSave).toHaveBeenCalledTimes(1);
  });
});
