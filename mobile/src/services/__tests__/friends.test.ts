import type { Find, Friend, FriendPin } from '@/core/friends';
import { friendPlaceID } from '@/core/friends';
import { migrate, migrations } from '@/db/migrations';
import { getSetting } from '@/db/settings';
import { memoryDb } from '@/db/testing';

import { createFriends, TooLargeError, type BackedUpMemory, type Backend, type FriendMemory } from '../friends';
import { saveMemory } from '../saveMemory';
import { fakes, START } from '../testing';
import { createUnlockGate, LockedError } from '../unlockGate';

const HERE = { latitude: 51.5, longitude: -0.1 };
const FAR = { latitude: 51.6, longitude: -0.1 };
const ANA = { id: 'ana', username: 'ana' };
const BEN = { id: 'ben', username: 'ben' };
const PIN: FriendPin = { ...HERE, owner: ANA, placeID: 'p1', name: 'Pier', memoryCount: 1 };
const PIN_ID = friendPlaceID('ana', 'p1');
/** As the server says it: no more about the friend than their name. */
const FOUND: Find = { friend: ANA, placeID: 'mine', placeName: 'Pier', foundAt: START };
const LEFT: FriendMemory = {
  id: 'm1', kind: 'photo', captured_at: START, time_zone: 'UTC', heading: null, note: 'hello',
  media_path: 'ana/m1/media.jpg', thumbnail_path: null,
};

function newServer() {
  return {
    online: true, account: 'me' as string | null, pins: [] as FriendPin[], tooLarge: false, opened: 0,
    files: new Set<string>(), shared: new Map<string, { memory: BackedUpMemory; people: string[]; backup: boolean }>(),
    refuse: null as string | null, uploads: 0,
    friends: [ANA, BEN] as Friend[], finds: [] as Find[], findsFail: false,
    /** Replace to hold an upload open. */
    gate: () => Promise.resolve(),
  };
}

/** One phone. Pass another's server to be the same person's next phone. */
function setup(server = newServer()) {
  const f = fakes();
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
      return { username: 'me', friends: server.friends, incoming: [], outgoing: [], blocked: [], backup: 0 };
    },
    setUsername: async () => 'ok',
    setAvatar: nothing, setAbout: nothing,
    requestFriend: async () => 'sent',
    answerFriend: nothing, removeFriend: nothing, block: nothing, unblock: nothing,
    nearby: async () => [],
    stopNearby: nothing,
    upload: async (path) => {
      reach();
      server.uploads++;
      await server.gate();
      if (server.tooLarge) throw new TooLargeError();
      server.files.add(path);
    },
    save: async (memory, people, backup) => {
      reach();
      if (memory.id === server.refuse) throw new Error('refused');
      server.shared.set(memory.id, { memory: memory as BackedUpMemory, people, backup });
    },
    backup: async () => {
      reach();
      return [...server.shared.values()].filter((m) => m.backup).map((m) => ({ ...m.memory, people: m.people }));
    },
    remove: async (id) => {
      reach();
      for (const key of id ? [id] : [...server.shared.keys()]) server.shared.delete(key);
      for (const file of server.files) if (!id || file.includes(id)) server.files.delete(file);
    },
    friendPlaces: async () => (reach(), server.pins),
    openFriendPlace: async () => (reach(), server.opened++, [LEFT]),
    hideFriendPlace: async () => void (server.pins = []),
    report: async () => void (server.pins = []),
    finds: async () => {
      reach();
      if (server.findsFail) throw new Error('no finds');
      return server.finds;
    },
    download: async (path) => {
      reach();
      if (server.refuse && path.includes(server.refuse)) throw new Error('refused');
      return `file:///cache/${path}`;
    },
    clearDownloads: () => undefined,
  };
  const friends = createFriends({
    db: f.db, backend, media: f.media, onPlaces: () => gate.reload(), onRestored: () => undefined,
  });
  const gate = createUnlockGate({ ...f, friendContent: friends.friendContent });
  gate.onFriendOpened((id) => void friends.load(id, HERE));
  const save = async (note = 'mine', at = HERE) => {
    const { memoryID, placeID } = await saveMemory(f, {
      kind: 'photo', capturedAt: START, at, locationSource: 'currentLocation', note,
      media: { kind: 'photo', uri: 'x' },
    });
    return { memoryID, placeID };
  };
  const goTo = (at: typeof HERE, accuracy = 10) => {
    f.clock.at += 1000;
    gate.onFix({ ...at, accuracy, timestamp: f.clock.at });
  };
  return { ...f, server, backend, friends, gate, save, goTo };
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

describe('backup', () => {
  /** A phone with backup on and everything sent. */
  async function backedUp(count = 2) {
    const phone = setup();
    await phone.friends.refresh();
    const saved = [];
    for (let i = 0; i < count; i++) saved.push(await phone.save(`note ${i}`));
    phone.friends.setBackup(true);
    await phone.friends.sync();
    return { ...phone, saved };
  }

  test('copies everything, shared with nobody', async () => {
    const { friends, server } = await backedUp();
    expect([...server.shared.values()]).toMatchObject([{ people: [], backup: true }, { people: [], backup: true }]);
    expect(server.files.size).toBe(4);
    expect(friends.getSnapshot()).toMatchObject({ waiting: 0, backup: { on: true, total: 2, waiting: 0, restoring: 0 } });
  });

  test('includes new memories and follows deletions', async () => {
    const { friends, gate, goTo, save, saved, server } = await backedUp();
    const { memoryID } = await save('later');
    gate.begin();
    goTo(HERE);
    gate.deleteMemory(saved[0]!.memoryID);
    await friends.sync();
    expect([...server.shared.keys()]).toEqual([saved[1]!.memoryID, memoryID]);
    expect(server.files.size).toBe(4);
  });

  test('sharing one doesn’t send its files again, and unsharing keeps the copy', async () => {
    const { friends, saved, server } = await backedUp();
    const { memoryID } = saved[0]!;
    const { uploads } = server;
    friends.share(memoryID, ['ben']);
    await friends.sync();
    expect(server.shared.get(memoryID)).toMatchObject({ people: ['ben'], backup: true });
    friends.share(memoryID, []);
    await friends.sync();
    expect(server.shared.get(memoryID)).toMatchObject({ people: [], backup: true });
    expect(server.uploads).toBe(uploads);
  });

  test('turning it off removes the copies, except what is shared', async () => {
    const { friends, saved, server } = await backedUp();
    friends.share(saved[0]!.memoryID, ['ben']);
    await friends.sync();
    server.online = false;
    friends.setBackup(false);
    await expect(friends.sync()).rejects.toThrow('offline');
    expect(friends.getSnapshot().backup).toMatchObject({ on: false, removing: 1 });
    server.online = true;
    await friends.refresh();
    expect([...server.shared.values()]).toMatchObject([{ people: ['ben'], backup: false, memory: { details: null } }]);
    expect(friends.getSnapshot().backup.removing).toBe(0);
  });

  test('comes back on a new phone, locked, with who it was shared with', async () => {
    const old = await backedUp();
    const { memoryID } = old.saved[0]!;
    old.friends.share(memoryID, ['ben']);
    await old.friends.sync();
    const { uploads } = old.server;

    const phone = setup(old.server);
    await phone.friends.refresh();
    expect(old.server.shared.size).toBe(2);
    phone.friends.setBackup(true);
    expect(phone.friends.getSnapshot().backup.restoring).toBeNull();
    await phone.friends.sync();
    expect(phone.friends.getSnapshot().backup).toMatchObject({ total: 2, waiting: 0, restoring: 0 });
    expect(phone.friends.sharedWith(memoryID)).toEqual(['ben']);
    expect(phone.media.files.size).toBe(4);
    expect(old.server.shared.get(memoryID)!.people).toEqual(['ben']);
    expect(old.server.uploads).toBe(uploads);

    const [place] = phone.gate.getSnapshot().places;
    expect(() => phone.gate.memories(place!.id)).toThrow(LockedError);
    phone.gate.begin();
    phone.goTo(HERE);
    expect(phone.gate.memories(place!.id)).toMatchObject([{ note: 'note 0', capturedAt: START }, { note: 'note 1' }]);
  });

  test('joins a place this phone already has', async () => {
    const old = await backedUp(1);
    const phone = setup(old.server);
    await phone.friends.refresh();
    // The fakes count IDs from the start on each phone. Real ones never repeat.
    for (let i = 0; i < 20; i++) phone.makeID();
    await phone.save('new');
    phone.friends.setBackup(true);
    await phone.friends.sync();
    expect(phone.gate.getSnapshot().places).toMatchObject([{ memoryCount: 2 }]);
    expect(old.server.shared.size).toBe(2);
  });

  test('carries on where it stopped, leaving nothing behind for one that failed', async () => {
    const old = await backedUp();
    old.server.refuse = old.saved[0]!.memoryID;
    const phone = setup(old.server);
    await phone.friends.refresh();
    phone.friends.setBackup(true);
    await expect(phone.friends.sync()).rejects.toThrow('refused');
    expect(phone.friends.getSnapshot().backup).toMatchObject({ total: 1, restoring: 1 });
    expect(phone.media.files.size).toBe(2);
    old.server.refuse = null;
    await phone.friends.refresh();
    expect(phone.friends.getSnapshot().backup).toMatchObject({ total: 2, restoring: 0 });
  });

  test('turning it off halfway keeps what this phone doesn’t have', async () => {
    const old = await backedUp();
    old.server.refuse = old.saved[0]!.memoryID;
    const phone = setup(old.server);
    await phone.friends.refresh();
    phone.friends.setBackup(true);
    await phone.friends.sync().catch(() => undefined);
    phone.friends.setBackup(false);
    await phone.friends.sync();
    expect([...old.server.shared.keys()]).toEqual([old.saved[0]!.memoryID]);
  });

  test('a deleted memory doesn’t come back when backup is turned on again', async () => {
    const { friends, gate, goTo, saved, server } = await backedUp();
    gate.begin();
    goTo(HERE);
    server.online = false;
    gate.deleteMemory(saved[0]!.memoryID);
    friends.setBackup(true);
    server.online = true;
    await friends.sync();
    expect(friends.getSnapshot().backup.total).toBe(1);
    expect(server.shared.size).toBe(1);
  });

  test('nothing of a video that is too large is sent', async () => {
    const { db, friends, save, server } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    db.run("UPDATE memory SET kind = 'video' WHERE id = ?", [memoryID]);
    server.tooLarge = true;
    friends.share(memoryID, ['ben']);
    await friends.sync();
    expect(server.uploads).toBe(1);
    expect(friends.getSnapshot().tooLarge).toBe(1);
  });

  test('erasing everything waits for an upload, so nothing is left on the server', async () => {
    const { friends, save, server } = setup();
    await friends.refresh();
    await save();
    await save();
    let finish = () => {};
    const held = new Promise<void>((resolve) => (finish = resolve));
    server.gate = () => held;
    friends.setBackup(true);
    const sending = friends.sync();
    await settle();
    const erasing = friends.removeAll();
    server.gate = () => Promise.resolve();
    finish();
    await Promise.all([sending, erasing]);
    expect(server.shared.size).toBe(0);
    expect(server.files.size).toBe(0);
    expect(friends.getSnapshot().backup.on).toBe(false);
  });

  test('offline, it stops after the first instead of trying each', async () => {
    const { friends, save, server, media } = setup();
    await friends.refresh();
    for (let i = 0; i < 3; i++) await save();
    const uri = jest.spyOn(media, 'uri');
    server.online = false;
    friends.setBackup(true);
    await expect(friends.sync()).rejects.toThrow('offline');
    // Both files of the first.
    expect(uri).toHaveBeenCalledTimes(2);
  });
});

describe('friends’ places', () => {
  test('are asked for along with the overview, once there is a username', async () => {
    const { backend, friends, gate, server } = setup();
    await friends.refresh();
    server.pins = [PIN];
    let answer = () => {};
    const { overview } = backend;
    backend.overview = () => new Promise<void>((resolve) => (answer = resolve)).then(overview);
    const refreshing = friends.refresh();
    await settle();
    expect(gate.getSnapshot().places).toHaveLength(1);
    answer();
    await refreshing;
  });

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

describe('finds', () => {
  test('are asked for on refresh, also the first time, and remembered offline', async () => {
    const { db, backend, media, friends, server } = setup();
    server.finds = [FOUND];
    await friends.refresh();
    expect(friends.getSnapshot().finds).toEqual([FOUND]);
    server.online = false;
    await expect(friends.refresh()).rejects.toThrow('offline');
    // Also after a restart.
    const again = createFriends({ db, backend, media, onPlaces: () => undefined, onRestored: () => undefined });
    expect(again.getSnapshot().finds).toEqual([FOUND]);
  });

  test('show the friend as they are now', async () => {
    const { friends, server } = setup();
    server.finds = [FOUND];
    await friends.refresh();
    const renamed = { id: 'ana', username: 'anna', avatar: 'new' };
    server.friends = [renamed, BEN];
    await friends.refreshOverview();
    expect(friends.getSnapshot().finds).toEqual([{ ...FOUND, friend: renamed }]);
  });

  test('go with a friend who is removed, and on signing out', async () => {
    const { db, friends, server } = setup();
    const bens = { ...FOUND, friend: BEN };
    server.finds = [FOUND, bens];
    await friends.refresh();
    server.friends = [BEN];
    await friends.removeFriend('ana');
    expect(friends.getSnapshot().finds).toEqual([bens]);
    await friends.signOut();
    expect(friends.getSnapshot().finds).toEqual([]);
    expect(getSetting(db, 'finds')).toBeNull();
  });

  test('failing to fetch them holds nothing else up', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { friends, gate, save, server } = setup();
    server.finds = [FOUND];
    await friends.refresh();
    const { memoryID } = await save();
    friends.share(memoryID, ['ben']);
    server.pins = [PIN];
    server.findsFail = true;
    await friends.refresh();
    expect(server.shared.has(memoryID)).toBe(true);
    expect(gate.getSnapshot().places.map((p) => p.id)).toContain(PIN_ID);
    // What was heard before stays.
    expect(friends.getSnapshot().finds).toEqual([FOUND]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

test('hiding memories on the map survives the update to four choices', () => {
  const db = memoryDb({ migrated: false });
  migrate(db, migrations.slice(0, 1));
  db.run("INSERT INTO setting (key, value) VALUES ('showPins', 'false')");
  migrate(db);
  expect(getSetting(db, 'mapFilter')).toBe('none');
});
