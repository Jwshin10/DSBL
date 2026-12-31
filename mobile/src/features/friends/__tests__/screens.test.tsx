import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, AppState } from 'react-native';

import { avatarCode, avatarOf } from '@/core/avatar';
import type { BackupState, FriendsState } from '@/services/friends';
import { TooManySpotsError } from '@/services/friends';
import { strings } from '@/strings';

import { SaveFlow } from '../../saving/SaveFlow';
import type { Draft } from '../../saving/drafts';
import { MapFilterSheet } from '../../map/MapFilterSheet';
import { backupStatus } from '../backup';
import { FriendsScreen } from '../FriendsScreen';
import { looksOf } from '../looks';
import { NearbyScreen } from '../NearbyScreen';
import { ProfileScreen } from '../ProfileScreen';

const ANA = { id: 'ana', username: 'ana' };
const BEN = { id: 'ben', username: 'ben' };
const s = strings.friends;
const agree = strings.legal.agree(14);
const flip = () => act(async () => void fireEvent.press(screen.getByRole('switch', { name: agree })));

const mockFriends = {
  state: null as unknown as FriendsState,
  sendCode: jest.fn(async () => 'sent'),
  codeSentTo: jest.fn((): string | null => null),
  awaitCode: jest.fn(),
  verifyCode: jest.fn(async () => false),
  signInWithPassword: jest.fn(async () => false),
  deleteAccount: jest.fn(async () => undefined),
  signOutOthers: jest.fn(async () => undefined),
  email: jest.fn(async (): Promise<string | null> => null),
  setUsername: jest.fn(async () => 'taken'),
  setAvatar: jest.fn(async () => undefined),
  setAbout: jest.fn(async () => 'ok'),
  removeFriend: jest.fn(async () => undefined),
  block: jest.fn(async (_id: string) => undefined),
  requestFriend: jest.fn(async () => 'sent'),
  sharedPlaces: jest.fn((): { placeID: string; count: number; stopping: number }[] => []),
  stopSharing: jest.fn(),
  answerFriend: jest.fn(async () => undefined),
  refreshOverview: jest.fn(async () => undefined),
  nearby: jest.fn(async () => [BEN]),
  stopNearby: jest.fn(async () => undefined),
  subscribe: () => () => undefined,
  getSnapshot: () => mockFriends.state,
};
const mockGate = { places: [] as unknown[] };
const mockDescribe = jest.fn(async (): Promise<{ name: string | null } | null> => null);
const mockSet = jest.fn();
const mockShare = jest.fn();
const mockSetBackup = jest.fn();
const mockSave = jest.fn(async (_draft?: unknown) => ({ memoryID: 'm1', placeID: 'p1' }));
jest.mock('@/services/app', () => ({
  get friends() { return mockFriends; },
  setBackup: (on: boolean) => mockSetBackup(on),
  shareMemory: (...args: unknown[]) => mockShare(...args),
  settings: { get: () => 'all', set: (...args: unknown[]) => mockSet(...args) },
  dataChanged: { subscribe: () => () => undefined },
  dataVersion: () => 0,
  clock: { now: () => 1_750_000_000_000 },
  gate: { getSnapshot: () => mockGate, subscribe: () => () => undefined },
  geocoder: { describe: () => mockDescribe() }, suggestions: {}, refreshArrivals: () => undefined,
}));
jest.mock('@/services/native/location', () => ({
  location: {
    getSnapshot: () => ({ permission: 'granted' }), subscribe: () => () => undefined,
    currentFix: () => ({ latitude: 51, longitude: 0, accuracy: 5, timestamp: 0 }),
  },
}));
jest.mock('../../saving/drafts', () => ({
  needsPlace: () => false, needsDate: () => false, previewUri: () => null,
  saveDraft: (draft: unknown) => mockSave(draft),
}));
const mockSealed = jest.fn();
jest.mock('../../saving/Sealed', () => ({ Sealed: (props: object) => (mockSealed(props), null) }));
jest.mock('../../saving/WhereStep', () => ({ WhereStep: () => null }));
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: { id?: string } = {};
jest.mock('expo-router', () => {
  const router = { push: (to: unknown) => mockPush(to), back: () => mockBack(), canGoBack: () => true, dismissAll: jest.fn() };
  return { useRouter: () => router, Redirect: () => null, useLocalSearchParams: () => mockParams };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const OFF: BackupState = { on: false, total: 0, waiting: 0, tooLarge: 0, unsupported: 0, noRoom: 0, restoring: 0, removing: 0 };
const signedIn = (over: object = {}): FriendsState => ({
  configured: true, accountID: 'me', waiting: 0, tooLarge: 0, unsupported: 0, noRoom: 0, backup: OFF,
  overview: { username: 'me', friends: [], incoming: [], outgoing: [], blocked: [], backup: 0, ...over },
});
const press = (name: string) => act(async () => void fireEvent.press(screen.getByRole('button', { name })));
const type = (label: string, text: string) => act(async () => void fireEvent.changeText(screen.getByLabelText(label), text));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockGate.places = [];
  // Jest has no phone to say the app is on screen.
  AppState.currentState = 'active';
});

describe('friends screen', () => {
  test('says so when there is no server', async () => {
    mockFriends.state = { ...signedIn(), configured: false };
    await render(<FriendsScreen />);
    expect(screen.getByText(s.unavailableTitle)).toBeTruthy();
  });

  test('shows which email is signed in, under Account and while choosing a username', async () => {
    const line = s.signedInAs('me@example.com');
    mockFriends.state = { ...signedIn(), overview: { ...signedIn().overview!, avatar: avatarCode(avatarOf({ id: 'me', username: 'me' })) } };
    mockFriends.email.mockResolvedValueOnce('me@example.com');
    const account = await render(<FriendsScreen />);
    expect(await screen.findByText(line)).toBeTruthy();
    await account.unmount();

    mockFriends.state = signedIn({ username: null });
    mockFriends.email.mockResolvedValueOnce('me@example.com');
    const naming = await render(<FriendsScreen />);
    expect(await screen.findByText(line)).toBeTruthy();
    await naming.unmount();

    // No address, no line.
    await render(<FriendsScreen />);
    expect(screen.queryByText(s.signedInAs(''), { exact: false })).toBeNull();
  });

  test('signs in with a code and says when it is wrong', async () => {
    mockFriends.state = { ...signedIn(), accountID: null, overview: null };
    await render(<FriendsScreen />);
    await type(s.email, ' me@example.com ');
    // Not before saying how old they are and agreeing, which is never switched on for them.
    expect(screen.getByRole('switch', { name: agree }).props.accessibilityState).toMatchObject({ checked: false });
    await press(s.sendCode);
    expect(mockFriends.sendCode).not.toHaveBeenCalled();
    await flip();
    await press(s.sendCode);
    expect(mockFriends.sendCode).toHaveBeenCalledWith('me@example.com');
    await type(s.code, '123 456');
    await press(s.signIn);
    expect(mockFriends.verifyCode).toHaveBeenCalledWith('me@example.com', '123456');
    expect(screen.getByText(s.wrongCode)).toBeTruthy();
  });

  test('comes back to typing a code that was sent, or to the address to change it', async () => {
    mockFriends.state = { ...signedIn(), accountID: null, overview: null };
    mockFriends.codeSentTo.mockReturnValueOnce('me@example.com');
    await render(<FriendsScreen />);
    expect(screen.getByText(s.codeSent('me@example.com'))).toBeTruthy();
    await press(s.otherEmail);
    expect(mockFriends.awaitCode).toHaveBeenCalledWith(null);
    expect(screen.getByLabelText(s.email).props.value).toBe('me@example.com');
  });

  test('lets a code be typed when no more are sent', async () => {
    mockFriends.state = { ...signedIn(), accountID: null, overview: null };
    mockFriends.sendCode.mockResolvedValueOnce('tooMany');
    await render(<FriendsScreen />);
    await type(s.email, 'me@example.com');
    expect(screen.queryByRole('button', { name: s.haveCode })).toBeNull();
    await flip();
    await press(s.sendCode);
    expect(screen.getByText(s.tooManyCodes)).toBeTruthy();
    await press(s.haveCode);
    expect(mockFriends.awaitCode).toHaveBeenCalledWith('me@example.com');
    expect(screen.queryByText(s.tooManyCodes)).toBeNull();
    await type(s.code, '123456');
    await press(s.signIn);
    expect(mockFriends.verifyCode).toHaveBeenCalledWith('me@example.com', '123456');
  });

  test('shows the terms and the privacy policy before signing in', async () => {
    mockFriends.state = { ...signedIn(), accountID: null, overview: null };
    await render(<FriendsScreen />);
    await press(strings.legal.terms);
    await press(strings.legal.privacy);
    expect(mockPush.mock.calls).toEqual([['/legal?page=terms'], ['/legal?page=privacy']]);
  });

  test('lets someone delete an account that has no username yet', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockFriends.state = { ...signedIn(), overview: { ...signedIn().overview!, username: null } };
    await render(<FriendsScreen />);
    await press(s.deleteAccount);
    expect(mockFriends.deleteAccount).not.toHaveBeenCalled();
    await act(async () => alert.mock.calls.at(-1)![2]![1]!.onPress!());
    expect(mockFriends.deleteAccount).toHaveBeenCalled();
    alert.mockRestore();
  });

  test('signs in with a password and says when it is wrong', async () => {
    mockFriends.state = { ...signedIn(), accountID: null, overview: null };
    await render(<FriendsScreen />);
    await press(s.usePassword);
    await type(s.email, ' me@example.com ');
    await type(s.password, 'secret');
    await press(s.signIn);
    expect(mockFriends.signInWithPassword).not.toHaveBeenCalled();
    await flip();
    await press(s.signIn);
    expect(mockFriends.signInWithPassword).toHaveBeenCalledWith('me@example.com', 'secret');
    expect(screen.getByText(s.wrongPassword)).toBeTruthy();
    await press(s.useCode);
    expect(screen.getByRole('button', { name: s.sendCode })).toBeTruthy();
  });

  test('signs out other phones once confirmed, and says if it couldn’t', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockFriends.state = signedIn();
    await render(<FriendsScreen />);
    await press(s.signOutOthers);
    expect(mockFriends.signOutOthers).not.toHaveBeenCalled();
    const confirm = () => act(async () => alert.mock.calls.at(-1)![2]![1]!.onPress!());
    mockFriends.signOutOthers.mockRejectedValueOnce(new Error('offline'));
    await confirm();
    expect(screen.getByText(s.failed)).toBeTruthy();
    await press(s.signOutOthers);
    await confirm();
    expect(screen.getByText(strings.common.done)).toBeTruthy();
    expect(screen.queryByText(s.failed)).toBeNull();
  });

  test('says why a rude username is refused', async () => {
    mockFriends.state = signedIn({ username: null });
    mockFriends.setUsername.mockResolvedValueOnce('rude');
    await render(<FriendsScreen />);
    await type(s.username, 'big_shit');
    await press(strings.common.save);
    expect(screen.getByText(s.rude)).toBeTruthy();
  });

  test('asks for a username first', async () => {
    mockFriends.state = signedIn({ username: null });
    await render(<FriendsScreen />);
    await type(s.username, '@Sam_1');
    await press(strings.common.save);
    expect(mockFriends.setUsername).toHaveBeenCalledWith('sam_1');
    expect(screen.getByText(s.taken)).toBeTruthy();
  });

  test('then gives them an avatar to keep or change', async () => {
    mockFriends.state = signedIn({ avatar: null });
    await render(<FriendsScreen />);
    expect(screen.getByText(strings.avatar.firstTitle)).toBeTruthy();
    await press(strings.avatar.parts.mood);
    await press(strings.avatar.choice(strings.avatar.parts.mood, 3, 5));
    await press(strings.common.save);
    const chosen = { ...looksOf(mockFriends.state, null)!, mood: 2 };
    expect(mockFriends.setAvatar).toHaveBeenCalledWith(avatarCode(chosen));
  });

  test('the avatar can wait, and isn’t asked for until the server knows of them', async () => {
    mockFriends.state = signedIn({ avatar: null });
    await render(<FriendsScreen />);
    await press(strings.avatar.later);
    expect(screen.getByText(s.list)).toBeTruthy();
    await screen.unmount();
    mockFriends.state = signedIn();
    await render(<FriendsScreen />);
    expect(screen.getByText(s.list)).toBeTruthy();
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
    await press(s.openProfile('ana'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/profile', params: { id: 'ana' } });
  });
});

describe('profiles', () => {
  const FRIEND = { ...ANA, avatar: '120000000', about: 'Likes piers', since: 1_750_000_000_000 };

  test('a friend’s shows their words and what they shared, and can end the friendship', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockParams = { id: 'ana' };
    mockGate.places = [
      { id: 'x', name: 'Old pier', memoryCount: 2, distance: null, friend: ANA },
      { id: 'y', name: 'Mine', memoryCount: 1, distance: null, friend: null },
    ];
    mockFriends.state = signedIn({ friends: [FRIEND] });
    await render(<ProfileScreen />);
    expect(screen.getByText('Likes piers')).toBeTruthy();
    expect(screen.getByText('Old pier')).toBeTruthy();
    expect(screen.queryByText('Mine')).toBeNull();
    await press(s.remove);
    expect(mockFriends.removeFriend).not.toHaveBeenCalled();
    await act(async () => alert.mock.calls[0]![2]![1]!.onPress!());
    expect(mockFriends.removeFriend).toHaveBeenCalledWith('ana');
  });

  test('a friend’s lists what you shared, and takes it back once confirmed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockParams = { id: 'ana' };
    mockGate.places = [{ id: 'y', name: 'Elm St', memoryCount: 3, distance: null, friend: null }];
    mockFriends.sharedPlaces.mockReturnValueOnce([{ placeID: 'y', count: 2, stopping: 1 }]);
    mockFriends.state = signedIn({ friends: [FRIEND] });
    await render(<ProfileScreen />);
    expect(screen.getByText('Elm St')).toBeTruthy();
    expect(screen.getByText(strings.common.memories(2))).toBeTruthy();
    expect(screen.getByText(strings.profile.stopping(1))).toBeTruthy();
    await press(strings.profile.stop);
    expect(mockFriends.stopSharing).not.toHaveBeenCalled();
    await act(async () => alert.mock.calls[0]![2]![1]!.onPress!());
    expect(mockFriends.stopSharing).toHaveBeenCalledWith('ana', 'y');
  });

  test('closes when they are no longer a friend', async () => {
    mockParams = { id: 'ana' };
    mockFriends.state = signedIn();
    await render(<ProfileScreen />);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test('your own can be changed once the server knows of profiles', async () => {
    mockFriends.state = signedIn({ avatar: '0', about: null });
    await render(<ProfileScreen />);
    await press(strings.profile.changeAvatar);
    expect(mockPush).toHaveBeenCalledWith('/avatar');
    await press(strings.profile.addAbout);
    await type(strings.profile.aboutPlaceholder, 'Hello');
    await press(strings.common.save);
    expect(mockFriends.setAbout).toHaveBeenCalledWith('Hello');
    await screen.unmount();
    mockFriends.state = signedIn();
    await render(<ProfileScreen />);
    expect(screen.getByText(strings.profile.needsServer)).toBeTruthy();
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
  expect(backupStatus({ ...on, noRoom: 4, unsupported: 1 }, 0)).toEqual([
    '5 memories backed up.', strings.settings.backUpUnsupported(1), strings.settings.backUpNoRoom(4),
  ]);
  expect(backupStatus({ ...on, restoring: 3 }, 0)[0]).toMatch(/^3 memories still to come back/);
  expect(backupStatus({ ...OFF, removing: 2 }, 5)[0]).toMatch(/^2 copies still to be removed/);
  expect(backupStatus(OFF, 0)).toEqual([]);
});

test('nearby says so when someone has looked from too many places', async () => {
  mockFriends.state = signedIn();
  mockFriends.nearby.mockRejectedValueOnce(new TooManySpotsError());
  await render(<NearbyScreen />);
  await act(async () => undefined);
  expect(screen.getByText(s.nearbyTooMany)).toBeTruthy();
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

/** Presses Block, checks it only asked, then confirms; the server then lists them as blocked. */
async function blockBen() {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockFriends.block.mockImplementationOnce(async () => {
    mockFriends.state = signedIn({ blocked: [BEN] });
    return undefined;
  });
  await press(s.block);
  expect(alert).toHaveBeenLastCalledWith(s.blockTitle('ben'), s.blockStrangerBody, expect.anything());
  expect(mockFriends.block).not.toHaveBeenCalled();
  await act(async () => alert.mock.calls[0]![2]![1]!.onPress!());
  expect(mockFriends.block).toHaveBeenCalledWith('ben');
}

test('a request can be blocked, once confirmed', async () => {
  mockFriends.state = signedIn({ incoming: [BEN] });
  await render(<FriendsScreen />);
  await blockBen();
  expect(screen.queryByText(s.requests)).toBeNull();
});

test.each([['new', []], ['already asked', [BEN]]])('someone nearby (%s) can be blocked and is hidden at once', async (_, outgoing) => {
  mockFriends.state = signedIn({ outgoing });
  await render(<NearbyScreen />);
  await act(async () => undefined);
  await blockBen();
  // Still in the last look, which found them before they were blocked.
  expect(mockFriends.nearby).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('ben')).toBeNull();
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

  const here = { latitude: 51, longitude: 0 };
  const there = { latitude: 52, longitude: 0 };
  const at = (key: string, spot: typeof here) =>
    ({ key, kind: 'note', at: spot, capturedAt: 1_700_000_000_000 }) as Draft;
  const save = (list: Draft[]) =>
    render(<SaveFlow inline drafts={list} onFinish={() => undefined} onCancel={() => undefined} />);
  test('finishes with how far off the roughest location may be, only for the phone’s own', async () => {
    mockFriends.state = signedIn({ friends: [] });
    const from = (key: string, locationSource: Draft['locationSource'], accuracy: number | null) =>
      ({ ...at(key, here), locationSource, accuracy }) as Draft;
    await save([from('a', 'currentLocation', 40), from('b', 'currentLocation', 60), from('c', 'photoMetadata', 90)]);
    expect(mockSealed).toHaveBeenLastCalledWith(expect.objectContaining({ rough: 60 }));
    await save([from('d', 'currentLocation', 25)]);
    expect(mockSealed).toHaveBeenLastCalledWith(expect.objectContaining({ rough: null }));
  });

  const rename = async (name: string, button: string = strings.share.changeName) => {
    await press(button);
    await type(strings.place.renameLabel, name);
    await press(strings.share.useName);
  };

  test('shows the name friends will see, and saves the one typed instead', async () => {
    mockFriends.state = signedIn({ friends: [ANA] });
    mockDescribe.mockResolvedValue({ name: '12 Elm Street' });
    await save([at('a', here)]);
    expect(screen.queryByText(strings.share.seeNamed('12 Elm Street'))).toBeNull();
    await press('ana');
    expect(screen.getByText(strings.share.seeNamed('12 Elm Street'))).toBeTruthy();
    await rename(' Home ');
    expect(screen.getByText(strings.share.seeNamed('Home'))).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
    await press(strings.share.save(1));
    expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ placeName: 'Home' }));
  });

  test('lets a place without a name yet be named', async () => {
    mockFriends.state = signedIn({ friends: [ANA] });
    mockDescribe.mockResolvedValue(null);
    await save([at('a', here)]);
    await press('ana');
    expect(screen.getByText(strings.share.seeLater)).toBeTruthy();
    await rename('Home', strings.share.nameNow);
    expect(screen.getByText(strings.share.seeNamed('Home'))).toBeTruthy();
  });

  test('lists each name once, including a place already saved', async () => {
    mockFriends.state = signedIn({ friends: [ANA] });
    mockGate.places = [{ id: 'p', name: 'The pier', coordinate: here, friend: null }];
    mockDescribe.mockResolvedValue({ name: 'Elm Park' });
    await save([at('a', here), at('b', there), at('c', there)]);
    await press('ana');
    expect(screen.getByText(strings.share.placesNamed('The pier', 1))).toBeTruthy();
    expect(screen.getByText(strings.share.placesNamed('Elm Park', 1))).toBeTruthy();
    expect(mockDescribe).toHaveBeenCalledTimes(1);
  });

  test('a memory kept private can have its place renamed too', async () => {
    mockFriends.state = signedIn({ friends: [ANA] });
    mockGate.places = [];
    mockDescribe.mockResolvedValue({ name: 'Elm Park' });
    await save([at('a', here)]);
    expect(screen.getByText(strings.place.seeNamed('Elm Park'))).toBeTruthy();
    expect(screen.queryByText(strings.share.seeNamed('Elm Park'))).toBeNull();
    await rename('Home');
    await press(strings.share.justMe);
    expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ placeName: 'Home' }));
    expect(mockShare).not.toHaveBeenCalled();
  });

  test('keeps it private if nobody is chosen', async () => {
    mockFriends.state = signedIn({ friends: [ANA] });
    await start();
    await press(strings.share.justMe);
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockShare).not.toHaveBeenCalled();
  });

  test('doesn’t ask people without friends', async () => {
    mockFriends.state = { configured: true, accountID: null, overview: null, waiting: 0, tooLarge: 0, unsupported: 0, noRoom: 0, backup: OFF };
    await start();
    await act(async () => undefined);
    expect(mockSave).toHaveBeenCalledTimes(1);
  });
});
