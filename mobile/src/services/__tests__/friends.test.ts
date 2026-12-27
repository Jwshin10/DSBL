import type { FriendPin } from '@/core/friends';
import { friendPlaceID } from '@/core/friends';
import { migrate, migrations } from '@/db/migrations';
import { getSetting } from '@/db/settings';
import { memoryDb } from '@/db/testing';

import { createFriends, TooLargeError, type Backend, type FriendMemory, type SharedMemory } from '../friends';
import { saveMemory } from '../saveMemory';
import { fakes, START } from '../testing';
import { createUnlockGate, LockedError } from '../unlockGate';

const HERE = { latitude: 51.5, longitude: -0.1 };
const FAR = { latitude: 51.6, longitude: -0.1 };
const ANA = { id: 'ana', username: 'ana' };
const BEN = { id: 'ben', username: 'ben' };
const PIN: FriendPin = { ...HERE, owner: ANA, placeID: 'p1', name: 'Pier', memoryCount: 1 };
const PIN_ID = friendPlaceID('ana', 'p1');
const LEFT: FriendMemory = {
  id: 'm1', kind: 'photo', captured_at: START, time_zone: 'UTC', heading: null, note: 'hello',
  media_path: 'ana/m1/media.jpg', thumbnail_path: null,
};

function setup() {
  const f = fakes();
  const server = {
    online: true, account: 'me' as string | null, pins: [] as FriendPin[], tooLarge: false, opened: 0,
    files: new Set<string>(), shared: new Map<string, { memory: SharedMemory; people: string[] }>(),
    refuse: null as string | null,
  };
  const reach = () => {
    if (!server.online) throw new Error('offline');
  };
  const nothing = async () => reach();
  const backend: Backend = {
    configured: true,
    account: async () => server.account,
    sendCode: async () => 'sent',
    verifyCode: async (_, code) => (code === '123456' ? (server.account = 'me') : null),
    signOut: async () => void (server.account = null),
    deleteAccount: nothing,
    overview: async () => {
      reach();
      return { username: 'me', friends: [ANA, BEN], incoming: [], outgoing: [], blocked: [] };
    },
    setUsername: async () => 'ok',
    requestFriend: async () => 'sent',
    answerFriend: nothing, removeFriend: nothing, block: nothing, unblock: nothing,
    nearby: async () => [],
    stopNearby: nothing,
    upload: async (path) => {
      reach();
      if (server.tooLarge) throw new TooLargeError();
      server.files.add(path);
    },
    share: async (memory, people) => {
      reach();
      if (memory.id === server.refuse) throw new Error('refused');
      server.shared.set(memory.id, { memory, people });
    },
    unshare: async (id) => {
      reach();
      if (id) server.shared.delete(id);
      else server.shared.clear();
    },
    friendPlaces: async () => (reach(), server.pins),
    openFriendPlace: async () => (reach(), server.opened++, [LEFT]),
    hideFriendPlace: async () => void (server.pins = []),
    report: async () => void (server.pins = []),
    download: async (path) => `file:///cache/${path}`,
    clearDownloads: () => undefined,
  };
  const friends = createFriends({ db: f.db, backend, media: f.media, onPlaces: () => gate.reload() });
  const gate = createUnlockGate({ ...f, friendContent: friends.friendContent });
  gate.onFriendOpened((id) => void friends.load(id, HERE));
  const save = async (note = 'mine') => {
    const { memoryID, placeID } = await saveMemory(f, {
      kind: 'photo', capturedAt: START, at: HERE, locationSource: 'currentLocation', note,
      media: { kind: 'photo', uri: 'x' },
    });
    return { memoryID, placeID };
  };
  const goTo = (at: typeof HERE, accuracy = 10) => {
    f.clock.at += 1000;
    gate.onFix({ ...at, accuracy, timestamp: f.clock.at });
  };
  return { ...f, server, friends, gate, save, goTo };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('sharing', () => {
  test('nothing is sent unless it was shared', async () => {
    const { friends, save, server } = setup();
    await save();
    await friends.refresh();
    expect(server.files.size).toBe(0);
    expect(server.shared.size).toBe(0);
  });

  test('sends the files and the memory to the chosen friends', async () => {
    const { friends, save, server } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    friends.share(memoryID, ['ben']);
    expect(friends.getSnapshot().waiting).toBe(1);
    await friends.sync();
    expect(server.shared.get(memoryID)).toMatchObject({ people: ['ben'], memory: { note: 'mine', ...HERE } });
    expect([...server.files]).toEqual([`me/${memoryID}/media.jpg`, `me/${memoryID}/thumbnail.jpg`]);
    expect(friends.getSnapshot().waiting).toBe(0);
  });

  test('waits while offline and catches up', async () => {
    const { friends, save, server } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    server.online = false;
    friends.share(memoryID, ['ben']);
    await expect(friends.sync()).rejects.toThrow('offline');
    expect(friends.getSnapshot().waiting).toBe(1);
    server.online = true;
    await friends.refresh();
    expect(server.shared.has(memoryID)).toBe(true);
  });

  test('follows edits and deletions', async () => {
    const { friends, gate, goTo, save, server } = setup();
    await friends.refresh();
    const { memoryID, placeID } = await save();
    friends.share(memoryID, ['ben']);
    await friends.sync();
    gate.begin();
    goTo(HERE);
    gate.setNote(memoryID, 'better');
    gate.renamePlace(placeID, 'Our bench');
    await friends.sync();
    expect(server.shared.get(memoryID)!.memory).toMatchObject({ note: 'better', place_name: 'Our bench' });
    gate.deleteMemory(memoryID);
    await friends.sync();
    expect(server.shared.size).toBe(0);
    expect(friends.sharedWith(memoryID)).toEqual([]);
  });

  test('choosing nobody stops sharing', async () => {
    const { friends, save, server } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    friends.share(memoryID, ['ben']);
    await friends.sync();
    friends.share(memoryID, []);
    await friends.sync();
    expect(server.shared.size).toBe(0);
  });

  test('one that is too large or refused does not hold up the others', async () => {
    const { friends, save, server } = setup();
    await friends.refresh();
    const [a, b, c] = [await save(), await save(), await save()];
    server.tooLarge = true;
    friends.share(a.memoryID, ['ben']);
    await friends.sync();
    expect(friends.getSnapshot()).toMatchObject({ tooLarge: 1, waiting: 0 });
    server.tooLarge = false;
    server.refuse = b.memoryID;
    friends.share(b.memoryID, ['ben']);
    friends.share(c.memoryID, ['ben']);
    await expect(friends.sync()).rejects.toThrow('refused');
    expect([...server.shared.keys()]).toEqual([c.memoryID]);
  });

  test('removing a friend takes them off what is shared', async () => {
    const { friends, save, server } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    friends.share(memoryID, ['ana', 'ben']);
    await friends.sync();
    await friends.removeFriend('ana');
    await settle();
    expect(server.shared.get(memoryID)!.people).toEqual(['ben']);
  });
});

describe('friends’ places', () => {
  test('stay locked, showing only who and how many, until the user is there', async () => {
    const { friends, gate, goTo, server } = setup();
    server.pins = [PIN];
    gate.begin();
    await friends.refresh();
    goTo(FAR);
    const [place] = gate.getSnapshot().places;
    expect(place).toMatchObject({ id: PIN_ID, open: false, friend: ANA, memoryCount: 1, fetched: null });
    expect(JSON.stringify(gate.getSnapshot())).not.toContain('hello');
    expect(() => gate.memories(PIN_ID)).toThrow(LockedError);
    expect(server.opened).toBe(0);
  });

  test('fetch their content on arrival and lock again on leaving', async () => {
    const { friends, gate, goTo, server } = setup();
    const back: string[][] = [];
    gate.onReturn((ids) => back.push(ids));
    server.pins = [PIN];
    gate.begin();
    await friends.refresh();
    goTo(HERE);
    expect(gate.getSnapshot().places[0]).toMatchObject({ open: true, fetched: 'loading' });
    await settle();
    expect(gate.getSnapshot().places[0]!.fetched).toBe('ready');
    expect(gate.memories(PIN_ID)).toMatchObject([{ note: 'hello', from: ANA, mediaUri: 'file:///cache/ana/m1/media.jpg' }]);
    expect(back).toEqual([[PIN_ID]]);
    goTo(FAR);
    goTo(FAR);
    expect(() => gate.memories(PIN_ID)).toThrow(LockedError);
  });

  test('say so when the content can’t be fetched, and work on trying again', async () => {
    const { friends, gate, goTo, server } = setup();
    server.pins = [PIN];
    gate.begin();
    await friends.refresh();
    server.online = false;
    goTo(HERE);
    await settle();
    expect(gate.getSnapshot().places[0]!.fetched).toBe('failed');
    server.online = true;
    await friends.load(PIN_ID, HERE);
    expect(gate.memories(PIN_ID)).toHaveLength(1);
  });

  test('are remembered offline, and gone after signing out', async () => {
    const { friends, gate, server } = setup();
    server.pins = [PIN];
    await friends.refresh();
    server.online = false;
    await expect(friends.refresh()).rejects.toThrow('offline');
    // Also after a restart.
    const { overview, accountID } = friends.getSnapshot();
    expect({ accountID, name: overview?.username }).toEqual({ accountID: 'me', name: 'me' });
    expect(gate.getSnapshot().places).toHaveLength(1);
    await friends.signOut();
    expect(gate.getSnapshot().places).toEqual([]);
    expect(friends.getSnapshot()).toMatchObject({ accountID: null, overview: null });
  });

  test('disappear when reported', async () => {
    const { friends, gate, goTo, server } = setup();
    server.pins = [PIN];
    gate.begin();
    await friends.refresh();
    goTo(HERE);
    await settle();
    await friends.report(gate.memories(PIN_ID)[0]!);
    expect(gate.getSnapshot().places).toEqual([]);
  });
});

test('hiding memories on the map survives the update to four choices', () => {
  const db = memoryDb({ migrated: false });
  migrate(db, migrations.slice(0, 1));
  db.run("INSERT INTO setting (key, value) VALUES ('showPins', 'false')");
  migrate(db);
  expect(getSetting(db, 'mapFilter')).toBe('none');
});
