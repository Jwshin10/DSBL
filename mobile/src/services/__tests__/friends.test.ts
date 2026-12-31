import type { Friend, FriendPin } from '@/core/friends';
import { friendPlaceID } from '@/core/friends';
import { tuning } from '@/core/tuning';
import { migrate, migrations } from '@/db/migrations';
import { getSetting } from '@/db/settings';
import { memoryDb } from '@/db/testing';

import {
  createFriends, NoRoomError, TooLargeError, UnsupportedError, type BackedUpMemory, type Backend, type FriendMemory,
} from '../friends';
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

function newServer() {
  return {
    online: true, account: 'me' as string | null, pins: [] as FriendPin[], tooLarge: false, opened: 0,
    files: new Set<string>(), shared: new Map<string, { memory: BackedUpMemory; people: string[]; backup: boolean }>(),
    refuse: null as string | null, uploads: 0, friends: [ANA, BEN] as Friend[], left: LEFT,
    unsupported: false,
    /** How many files fit. */
    room: Infinity,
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
    signInWithPassword: async (_, password) => (password === 'secret' ? (server.account = 'me') : null),
    verifyCode: async (_, code) => (code === '123456' ? (server.account = 'me') : null),
    email: async () => (server.account ? 'me@example.com' : null),
    signOut: async () => void (server.account = null),
    signOutOthers: nothing,
    deleteAccount: nothing,
    overview: async () => {
      reach();
      const backup = [...server.shared.values()].filter((m) => m.backup).length;
      return { username: 'me', friends: server.friends, incoming: [], outgoing: [], blocked: [], backup };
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
      if (server.unsupported) throw new UnsupportedError();
      if (server.files.size >= server.room) throw new NoRoomError();
      server.files.add(path);
    },
    hasRoom: async () => (reach(), server.files.size < server.room),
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
    openFriendPlace: async () => (reach(), server.opened++, [server.left]),
    hideFriendPlace: async () => void (server.pins = []),
    report: async () => void (server.pins = []),
    download: async (path) => {
      reach();
      if (server.refuse && path.includes(server.refuse)) throw new Error('refused');
      return `file:///cache/${path}`;
    },
    clearDownloads: () => undefined,
  };
  const friends = createFriends({
    db: f.db, clock: f.clock, backend, media: f.media, onPlaces: () => gate.reload(), onRestored: () => gate.reload(),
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

describe('rude words', () => {
  test('a friend’s are starred out: notes, place names and bios', async () => {
    const { friends, gate, server, goTo, db } = setup();
    server.pins = [{ ...PIN, name: 'Shit pier' }];
    server.left = { ...LEFT, note: 'fuck, it rained' };
    server.friends = [{ ...ANA, about: 'I like shit films' }];
    gate.begin();
    await friends.refresh();
    expect(friends.getSnapshot().overview?.friends[0]?.about).toBe('I like **** films');
    expect(getSetting(db, 'friends')?.friends[0]?.about).toBe('I like **** films');
    expect(gate.getSnapshot().places.find((p) => p.id === PIN_ID)?.name).toBe('**** pier');
    goTo(HERE);
    await settle();
    expect(friends.friendContent.memories(PIN_ID)[0]?.note).toBe('****, it rained');
  });

  test('the user’s own are sent as written, as they may be a backup', async () => {
    const { friends, server, save } = setup();
    await friends.refresh();
    const { memoryID } = await save('shit weather');
    friends.share(memoryID, ['ben']);
    await friends.sync();
    expect(server.shared.get(memoryID)?.memory.note).toBe('shit weather');
  });

  test('a username or bio with one never reaches the server', async () => {
    const { friends, backend } = setup();
    await friends.refresh();
    const name = jest.spyOn(backend, 'setUsername');
    const about = jest.spyOn(backend, 'setAbout');
    expect(await friends.setUsername('big_shit')).toBe('rude');
    expect(await friends.setAbout('fuck off')).toBe('rude');
    expect(name).not.toHaveBeenCalled();
    expect(about).not.toHaveBeenCalled();
    expect(await friends.setUsername('sam')).toBe('ok');
    expect(await friends.setAbout('Hello')).toBe('ok');
  });
});

test('signs in with a password, and not with a wrong one', async () => {
  const { friends } = setup({ ...newServer(), account: null });
  await friends.refresh();
  expect(await friends.signInWithPassword('a@example.com', 'wrong')).toBe(false);
  expect(friends.getSnapshot().accountID).toBeNull();
  expect(await friends.signInWithPassword('a@example.com', 'secret')).toBe(true);
  expect(friends.getSnapshot().overview?.username).toBe('me');
});

describe('sharing', () => {
  test('nothing is sent unless it was shared', async () => {
    const { friends, save, server } = setup();
    await save();
    await friends.refresh();
    expect(server.files.size).toBe(0);
    expect(server.shared.size).toBe(0);
  });

  test('with backup off, only what is shared is read', async () => {
    const { friends, save, server, db } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    await save();
    await save();
    friends.share(memoryID, ['ben']);
    const reads = jest.spyOn(db, 'all');
    await friends.sync();
    expect(reads.mock.calls.map(([sql]) => sql)).not.toContain('SELECT * FROM memory');
    expect([...server.shared.keys()]).toEqual([memoryID]);
    expect(friends.getSnapshot()).toMatchObject({ waiting: 0, backup: { on: false, total: 3 } });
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

  test('a kind of file the server doesn’t take is given up on', async () => {
    const { friends, save, server } = setup();
    await friends.refresh();
    server.unsupported = true;
    friends.share((await save()).memoryID, ['ben']);
    await friends.sync();
    expect(friends.getSnapshot()).toMatchObject({ unsupported: 1, tooLarge: 0, waiting: 0 });
    const { uploads } = server;
    await friends.refresh();
    expect(server.uploads).toBe(uploads);
  });

  test('without room the rest waits, without sending files for nothing, until there is room', async () => {
    const { friends, gate, save, server, goTo } = setup();
    await friends.refresh();
    server.room = 2;
    const [a, b, c] = [await save(), await save(), await save()];
    for (const { memoryID } of [a, b, c]) friends.share(memoryID, ['ben']);
    await friends.sync();
    expect([...server.shared.keys()]).toEqual([a.memoryID]);
    expect(friends.getSnapshot()).toMatchObject({ noRoom: 2, waiting: 0 });
    // Both files of the first, and of the second. Nothing of the third.
    expect(server.uploads).toBe(4);
    await friends.refresh();
    expect(server.uploads).toBe(4);

    // Deleting one makes room for the next, in the same go.
    gate.begin();
    goTo(HERE);
    gate.deleteMemory(a.memoryID);
    await friends.sync();
    expect([...server.shared.keys()]).toEqual([b.memoryID]);
    expect(friends.getSnapshot()).toMatchObject({ noRoom: 1, waiting: 0 });
    server.room = Infinity;
    await friends.refresh();
    expect(server.shared.size).toBe(2);
    expect(friends.getSnapshot().noRoom).toBe(0);
  });

  test('knows when copies stay on the server because the user is signed out', async () => {
    const { friends, save } = setup();
    await friends.refresh();
    friends.share((await save()).memoryID, ['ben']);
    await friends.sync();
    expect(friends.leftOnServer()).toBe(false);
    await friends.signOut();
    expect(friends.leftOnServer()).toBe(true);
    await friends.signInWithPassword('a@example.com', 'secret');
    await friends.removeAll();
    await friends.signOut();
    expect(friends.leftOnServer()).toBe(false);
  });

  test('a refused memory doesn’t send its files again, unless they were removed', async () => {
    const { friends, save, server } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    server.refuse = memoryID;
    friends.share(memoryID, ['ben']);
    await expect(friends.sync()).rejects.toThrow('refused');
    await expect(friends.retry()).rejects.toThrow('refused');
    expect(server.uploads).toBe(2);

    friends.share(memoryID, []);
    await friends.sync();
    expect(server.files.size).toBe(0);
    server.refuse = null;
    friends.share(memoryID, ['ben']);
    await friends.sync();
    expect(server.uploads).toBe(4);
    expect(server.files.size).toBe(2);
    expect(server.shared.has(memoryID)).toBe(true);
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

describe('a friendship that ended without this phone', () => {
  /** A memory shared with ben, sent. */
  async function sharing() {
    const phone = setup();
    phone.server.friends = [{ ...ANA, since: 1 }, { ...BEN, since: 1 }];
    await phone.friends.refresh();
    const saved = await phone.save();
    phone.friends.share(saved.memoryID, ['ana', 'ben']);
    await phone.friends.sync();
    return { ...phone, ...saved };
  }
  const people = (server: ReturnType<typeof newServer>, id: string) => server.shared.get(id)!.people;

  test('stays ended for what was shared, also after becoming friends again', async () => {
    const { friends, gate, server, memoryID, placeID } = await sharing();
    server.friends = [{ ...ANA, since: 1 }];
    await friends.refresh();
    server.friends = [{ ...ANA, since: 1 }, { ...BEN, since: 2 }];
    await friends.refresh();
    gate.renamePlace(placeID, 'Our bench');
    await friends.sync();
    expect(friends.sharedPlaces('ben')).toEqual([]);
    expect(people(server, memoryID)).toEqual(['ana']);
  });

  test('is noticed even if they were friends again by the next look', async () => {
    const { friends, server, memoryID } = await sharing();
    server.friends = [{ ...ANA, since: 1 }, { ...BEN, since: 2 }];
    await friends.refresh();
    expect(friends.sharedWith(memoryID)).toEqual(['ana']);
    expect(people(server, memoryID)).toEqual(['ana']);
    // Sharing with them anew is kept.
    friends.share(memoryID, ['ana', 'ben']);
    await friends.refresh();
    expect(people(server, memoryID)).toEqual(['ana', 'ben']);
  });

  test('a server that never said since when changes nothing', async () => {
    const { friends, server, memoryID } = await sharing();
    server.friends = [ANA, BEN];
    await friends.refresh();
    server.friends = [{ ...ANA, since: 1 }, { ...BEN, since: 1 }];
    await friends.refresh();
    expect(friends.sharedWith(memoryID)).toEqual(['ana', 'ben']);
  });

  test('an old answer that arrives late does not remove a new friend', async () => {
    const { friends, backend, server, save } = await sharing();
    const read = backend.overview;
    let arrive = () => undefined as void;
    backend.overview = async () => {
      const old = await read();
      await new Promise<void>((resolve) => void (arrive = resolve));
      return old;
    };
    const late = friends.refreshOverview();
    await settle();
    backend.overview = read;
    server.friends = [...server.friends, { id: 'cat', username: 'cat', since: 3 }];
    await friends.refreshOverview();
    const { memoryID } = await save();
    friends.share(memoryID, ['cat']);
    arrive();
    await late;
    expect(friends.sharedWith(memoryID)).toEqual(['cat']);
    expect(friends.getSnapshot().overview!.friends).toHaveLength(3);
  });
});

describe('stopping sharing from a profile', () => {
  /** Two places shared with ana and ben, sent. */
  async function sharing() {
    const phone = setup();
    await phone.friends.refresh();
    const near = await phone.save('near');
    const also = await phone.save('also');
    const far = await phone.save('far', FAR);
    for (const { memoryID } of [near, also, far]) phone.friends.share(memoryID, ['ana', 'ben']);
    await phone.friends.sync();
    return { ...phone, near, also, far };
  }

  test('lists places and counts, and nothing about what is there', async () => {
    const { friends, near, far } = await sharing();
    expect(friends.sharedPlaces('ana')).toEqual([
      { placeID: near.placeID, count: 2, stopping: 0 },
      { placeID: far.placeID, count: 1, stopping: 0 },
    ]);
    expect(friends.sharedPlaces('cat')).toEqual([]);
  });

  test('takes one friend off one place, then off everything', async () => {
    const { friends, near, also, far, server } = await sharing();
    friends.stopSharing('ana', near.placeID);
    await friends.sync();
    expect(server.shared.get(near.memoryID)!.people).toEqual(['ben']);
    expect(server.shared.get(also.memoryID)!.people).toEqual(['ben']);
    expect(server.shared.get(far.memoryID)!.people).toEqual(['ana', 'ben']);
    expect(friends.sharedPlaces('ana')).toEqual([{ placeID: far.placeID, count: 1, stopping: 0 }]);
    friends.stopSharing('ana');
    await friends.sync();
    expect(server.shared.get(far.memoryID)!.people).toEqual(['ben']);
    expect(friends.sharedPlaces('ana')).toEqual([]);
    expect(friends.sharedPlaces('ben')).toHaveLength(2);
  });

  test('offline, stays listed as stopping until the server is told', async () => {
    const { friends, far, server } = await sharing();
    friends.share(far.memoryID, ['ana']);
    await friends.sync();
    server.online = false;
    friends.stopSharing('ana', far.placeID);
    await friends.sync().catch(() => undefined);
    expect(friends.sharedPlaces('ana')).toContainEqual({ placeID: far.placeID, count: 0, stopping: 1 });
    expect(server.shared.get(far.memoryID)!.people).toEqual(['ana']);
    server.online = true;
    await friends.refresh();
    expect(server.shared.has(far.memoryID)).toBe(false);
    expect(friends.sharedPlaces('ana')).toHaveLength(1);
  });

  test('keeps the backup copy of a memory', async () => {
    const { friends, far, server } = await sharing();
    friends.setBackup(true);
    await friends.sync();
    server.online = false;
    friends.stopSharing('ana', far.placeID);
    friends.stopSharing('ben', far.placeID);
    await friends.sync().catch(() => undefined);
    expect(friends.sharedPlaces('ben')).toContainEqual({ placeID: far.placeID, count: 0, stopping: 1 });
    server.online = true;
    await friends.refresh();
    expect(server.shared.get(far.memoryID)).toMatchObject({ people: [], backup: true });
    expect(friends.sharedPlaces('ben')).not.toContainEqual(expect.objectContaining({ placeID: far.placeID }));
  });

  test('something never sent is simply gone', async () => {
    const { friends, save, server } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    server.online = false;
    friends.share(memoryID, ['ana']);
    friends.stopSharing('ana');
    expect(friends.sharedPlaces('ana')).toEqual([]);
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

describe('what goes ahead of the queue', () => {
  /** Holds each upload until let through, and notes what the server is told, in order. */
  function slow(phone: ReturnType<typeof setup>) {
    const { server, backend } = phone;
    const told: string[] = [];
    const held: (() => void)[] = [];
    server.gate = () => new Promise<void>((resolve) => held.push(resolve));
    const { save, remove } = backend;
    backend.save = async (memory, people, backup) => {
      told.push(`save ${memory.id} ${people.join()}`);
      await save(memory, people, backup);
    };
    backend.remove = async (id) => {
      told.push(`remove ${id}`);
      await remove(id);
    };
    /** Lets the current uploads finish, up to the next memory's. */
    const next = async () => {
      held.splice(0).forEach((finish) => finish());
      await settle();
    };
    const drain = async () => {
      while (held.length > 0) await next();
    };
    return { told, next, drain };
  }

  /** Two sent to Ana, then several that only wait to be backed up, the first on its way. */
  async function queued() {
    const phone = setup();
    const { friends, save, gate, goTo } = phone;
    await friends.refresh();
    const shared = (await save('shared')).memoryID;
    const doomed = (await save('doomed')).memoryID;
    for (const id of [shared, doomed]) friends.share(id, ['ana']);
    await friends.sync();
    const waiting: string[] = [];
    for (let i = 0; i < 4; i++) waiting.push((await save(`waiting ${i}`)).memoryID);
    gate.begin();
    goTo(HERE);
    const server = slow(phone);
    friends.setBackup(true);
    const sending = friends.sync();
    await settle();
    return { ...phone, ...server, shared, doomed, waiting, sending };
  }

  test('stop sharing, a deletion and a new share are sent after the current one', async () => {
    const { friends, gate, shared, doomed, waiting, sending, told, next, drain } = await queued();
    friends.share(waiting[3]!, ['ben']);
    gate.deleteMemory(doomed);
    friends.stopSharing('ana', undefined);
    await next();
    await drain();
    await sending;
    const first = told.findIndex((line) => line.startsWith(`save ${waiting[0]}`));
    expect(told.slice(first + 1, first + 4)).toEqual([
      `save ${shared} `, `remove ${doomed}`, `save ${waiting[3]} ben`,
    ]);
  });

  test('sharing the one on its way follows it, without waiting for the rest', async () => {
    const { friends, waiting, sending, told, drain } = await queued();
    friends.share(waiting[0]!, ['ben']);
    await drain();
    await sending;
    const first = told.indexOf(`save ${waiting[0]} `);
    expect(told[first + 1]).toBe(`save ${waiting[0]} ben`);
  });

  test('one that is waiting keeps its turn when someone is added to it', async () => {
    const { friends, waiting, sending, told, drain } = await queued();
    friends.share(waiting[2]!, ['ben']);
    friends.share(waiting[3]!, ['ben']);
    friends.share(waiting[2]!, ['ben', 'ana']);
    await drain();
    await sending;
    const first = told.findIndex((line) => line.startsWith(`save ${waiting[0]}`));
    expect(told.slice(first + 1, first + 3)).toEqual([`save ${waiting[2]} ben,ana`, `save ${waiting[3]} ben`]);
  });

  test('backup uploads that failed don’t go ahead of anything asked for since', async () => {
    const phone = setup();
    const { friends, save, gate, goTo, server } = phone;
    await friends.refresh();
    const shared = (await save('shared')).memoryID;
    const doomed = (await save('doomed')).memoryID;
    for (const id of [shared, doomed]) friends.share(id, ['ana']);
    await friends.sync();
    for (let i = 0; i < 3; i++) await save(`waiting ${i}`);
    server.gate = () => Promise.reject(new Error('weak signal'));
    friends.setBackup(true);
    await expect(friends.sync()).rejects.toThrow('weak signal');

    const fresh = (await save('fresh')).memoryID;
    gate.begin();
    goTo(HERE);
    const { told, drain } = slow(phone);
    friends.share(fresh, ['ben']);
    gate.deleteMemory(doomed);
    friends.stopSharing('ana');
    const sending = friends.sync();
    await settle();
    await drain();
    await sending;
    expect(told.slice(0, 3)).toEqual([`save ${shared} `, `remove ${doomed}`, `save ${fresh} ben`]);
    expect(told).toHaveLength(6);
  });

  test('a share that was never acknowledged is taken back first', async () => {
    const phone = setup();
    const { friends, save, server } = phone;
    await friends.refresh();
    await save('first');
    const { memoryID } = await save('second');
    friends.setBackup(true);
    server.refuse = memoryID;
    friends.share(memoryID, ['ben']);
    await expect(friends.sync()).rejects.toThrow('refused');
    server.refuse = null;
    await save('third');
    const { told, drain } = slow(phone);
    friends.share(memoryID, []);
    const sending = friends.sync();
    await settle();
    await drain();
    await sending;
    expect(told[0]).toBe(`save ${memoryID} `);
  });

  test('a failing one is tried once in a run', async () => {
    const { friends, save, server } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    await save();
    server.refuse = memoryID;
    friends.setBackup(true);
    await expect(friends.sync()).rejects.toThrow('refused');
    expect(server.shared.size).toBe(1);
  });

  test('during a restore too', async () => {
    const old = setup();
    await old.friends.refresh();
    for (let i = 0; i < 3; i++) await old.save(`note ${i}`);
    old.friends.setBackup(true);
    await old.friends.sync();

    const phone = setup(old.server);
    await phone.friends.refresh();
    for (let i = 0; i < 20; i++) phone.makeID();
    const { memoryID } = await phone.save('new', FAR);
    const events: string[] = [];
    const { download, save } = phone.backend;
    let shareIt = true;
    phone.backend.download = async (path) => {
      events.push('download');
      if (shareIt) phone.friends.share(memoryID, ['ben']);
      shareIt = false;
      return download(path);
    };
    phone.backend.save = async (memory, people, backup) => {
      events.push(`save ${memory.id}`);
      await save(memory, people, backup);
    };
    phone.friends.setBackup(true);
    await phone.friends.sync();
    // Both files of the first to come back, then the new share.
    expect(events.slice(0, 3)).toEqual(['download', 'download', `save ${memoryID}`]);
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
    expect(await friends.email()).toBe('me@example.com');
    await friends.signOut();
    expect(await friends.email()).toBeNull();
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

describe('waiting for a sign-in code', () => {
  test('remembers the address until the code is too old', async () => {
    const { friends, clock } = setup();
    expect(friends.codeSentTo()).toBeNull();
    await friends.sendCode('me@example.com');
    clock.at += tuning.signInCodeLife - 1;
    expect(friends.codeSentTo()).toBe('me@example.com');
    clock.at += 1;
    expect(friends.codeSentTo()).toBeNull();
  });

  test('remembers nothing when no code was sent', async () => {
    const { friends, backend } = setup();
    backend.sendCode = async () => 'tooMany';
    await friends.sendCode('me@example.com');
    expect(friends.codeSentTo()).toBeNull();
  });

  test('forgets it after signing in, not after a wrong code', async () => {
    const { friends } = setup();
    await friends.sendCode('me@example.com');
    await friends.verifyCode('me@example.com', '000000');
    expect(friends.codeSentTo()).toBe('me@example.com');
    await friends.verifyCode('me@example.com', '123456');
    expect(friends.codeSentTo()).toBeNull();
  });
});

describe('keeping count', () => {
  type Phone = ReturnType<typeof setup>;

  /** Every state screens were told of is what counting everything afresh would have said. */
  function watch({ db, clock, backend, media, friends }: Phone) {
    const told = { times: 0 };
    friends.subscribe(() => {
      told.times++;
      const fresh = createFriends({ db, clock, backend, media, onPlaces: () => undefined, onRestored: () => undefined });
      const now = friends.getSnapshot();
      // Only the phone that is restoring knows how many are still to come.
      expect(now).toEqual({ ...fresh.getSnapshot(), backup: { ...fresh.getSnapshot().backup, restoring: now.backup.restoring } });
    });
    return told;
  }
  /** How often every memory was read at once. */
  const fullReads = (reads: jest.SpyInstance) => reads.mock.calls.filter(([sql]) => sql === 'SELECT * FROM memory').length;

  async function withMemories(count: number) {
    const phone = setup();
    await phone.friends.refresh();
    const ids: string[] = [];
    for (let i = 0; i < count; i++) ids.push((await phone.save(`note ${i}`)).memoryID);
    return { ...phone, ids };
  }

  test('backing up and turning it off again keep the counts right at every step', async () => {
    const phone = await withMemories(6);
    const { friends, ids, server } = phone;
    friends.share(ids[0]!, ['ana']);
    const told = watch(phone);

    friends.setBackup(true);
    await friends.sync();
    expect(server.shared.size).toBe(6);
    expect(friends.getSnapshot().backup).toMatchObject({ total: 6, waiting: 0 });

    friends.setBackup(false);
    await friends.sync();
    expect([...server.shared.keys()]).toEqual([ids[0]]);
    expect(friends.getSnapshot().backup).toMatchObject({ removing: 0 });
    expect(told.times).toBeGreaterThan(10);
  });

  test('how often everything is read does not grow with how much there is', async () => {
    const readsFor = async (count: number) => {
      const phone = await withMemories(count);
      const reads = jest.spyOn(phone.db, 'all');
      phone.friends.setBackup(true);
      await phone.friends.sync();
      phone.friends.setBackup(false);
      await phone.friends.sync();
      expect(phone.server.shared.size).toBe(0);
      const total = fullReads(reads);
      reads.mockRestore();
      return total;
    };
    expect(await readsFor(8)).toBe(await readsFor(2));
  });

  test('what is too large or refused is still counted right', async () => {
    const phone = await withMemories(3);
    const { friends, server, ids } = phone;
    watch(phone);
    server.refuse = ids[1]!;
    friends.setBackup(true);
    await expect(friends.sync()).rejects.toThrow('refused');
    expect(friends.getSnapshot().backup).toMatchObject({ total: 3, waiting: 1 });
    server.refuse = null;
    await friends.sync();
    server.tooLarge = true;
    friends.share((await phone.save('large')).memoryID, ['ben']);
    await friends.sync();
    expect(friends.getSnapshot()).toMatchObject({ tooLarge: 1, waiting: 0, backup: { total: 4, waiting: 0, tooLarge: 1 } });
  });

  test('a memory deleted while it is on its way is counted right', async () => {
    const phone = await withMemories(2);
    const { friends, server, gate, goTo, ids } = phone;
    gate.begin();
    goTo(HERE);
    watch(phone);
    let release = () => undefined as void;
    const held = new Promise<void>((resolve) => (release = resolve));
    server.gate = () => held;
    friends.setBackup(true);
    const sending = friends.sync();
    await settle();
    gate.deleteMemory(ids[0]!);
    release();
    void friends.sync();
    await sending;
    expect([...server.shared.keys()]).toEqual([ids[1]]);
    expect(friends.getSnapshot().backup).toMatchObject({ total: 1, waiting: 0, removing: 0 });
  });

  test('restoring on a new phone reads every memory once, not once for each', async () => {
    const old = await withMemories(5);
    old.friends.setBackup(true);
    await old.friends.sync();

    const phone = setup(old.server);
    await phone.friends.refresh();
    const reads = jest.spyOn(phone.db, 'all');
    phone.friends.setBackup(true);
    await phone.friends.sync();
    expect(fullReads(reads)).toBeLessThanOrEqual(3);
    reads.mockRestore();
    expect(phone.friends.getSnapshot().backup).toMatchObject({ total: 5, waiting: 0, restoring: 0 });
  });

  test('choosing who one is for doesn’t read all the others again', async () => {
    const phone = await withMemories(4);
    const { friends, ids, db } = phone;
    friends.setBackup(true);
    await friends.sync();
    const reads = jest.spyOn(db, 'all');
    friends.share(ids[1]!, ['ana']);
    expect(friends.getSnapshot()).toMatchObject({ waiting: 1, backup: { waiting: 1 } });
    friends.share(ids[2]!, ['ana']);
    friends.share(ids[1]!, []);
    expect(fullReads(reads)).toBe(0);
    reads.mockRestore();
    expect(friends.getSnapshot()).toMatchObject({ waiting: 1, backup: { total: 4, waiting: 1 } });
    watch(phone);
    friends.share(ids[3]!, ['ben']);
    await friends.sync();
    expect(friends.getSnapshot()).toMatchObject({ waiting: 0, backup: { waiting: 0 } });
  });

  test('places are read as memories come back, not once for each', async () => {
    const old = await withMemories(5);
    old.friends.setBackup(true);
    await old.friends.sync();

    const phone = setup(old.server);
    await phone.friends.refresh();
    let read = 0;
    phone.gate.subscribe(() => void read++);
    phone.friends.setBackup(true);
    await phone.friends.sync();
    // Once as the first one arrives, and once when all have.
    expect(read).toBe(2);
    expect(phone.gate.getSnapshot().places).toMatchObject([{ memoryCount: 5 }]);
  });

  test('screens are not told when nothing they show has changed', async () => {
    const { friends, save } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    friends.share(memoryID, ['ana', 'ben']);
    const before = friends.getSnapshot();
    let told = 0;
    friends.subscribe(() => void told++);
    await friends.refreshOverview();
    expect(told).toBe(0);
    expect(friends.getSnapshot()).toBe(before);
    // The counts stay as they were, but a profile now has something else to show.
    friends.share(memoryID, ['ben']);
    expect(told).toBe(1);
    expect(friends.getSnapshot()).toEqual(before);
  });
});

test('a quiet retry keeps saying a friend’s place failed until it arrives', async () => {
  const { friends, gate, goTo, server } = setup();
  server.pins = [PIN];
  await friends.refresh();
  server.online = false;
  gate.begin();
  goTo(HERE);
  await settle();
  expect(friends.friendContent.status(PIN_ID)).toBe('failed');

  const failing = friends.load(PIN_ID, HERE, true);
  expect(friends.friendContent.status(PIN_ID)).toBe('failed');
  await failing;

  server.online = true;
  const retry = friends.load(PIN_ID, HERE, true);
  expect(friends.friendContent.status(PIN_ID)).toBe('failed');
  // Try again pressed meanwhile.
  await friends.load(PIN_ID, HERE);
  expect(friends.friendContent.status(PIN_ID)).toBe('loading');
  await retry;
  expect(friends.friendContent.status(PIN_ID)).toBe('ready');
  expect(server.opened).toBe(1);
});

test('a retry after backup was turned off offline updates the count of copies', async () => {
  const { friends, save, server } = setup();
  await friends.refresh();
  await save();
  friends.setBackup(true);
  await friends.sync();
  await friends.refreshOverview();
  expect(friends.getSnapshot().overview?.backup).toBe(1);

  server.online = false;
  friends.setBackup(false);
  await expect(friends.retry()).rejects.toThrow('offline');
  server.online = true;
  await friends.retry();
  expect(server.shared.size).toBe(0);
  expect(friends.getSnapshot().overview?.backup).toBe(0);
});

test('copies this phone never sent are counted once each time the app opens', async () => {
  const old = setup();
  await old.friends.refresh();
  await old.save();
  old.friends.setBackup(true);
  await old.friends.sync();

  const phone = setup(old.server);
  const asked = jest.spyOn(phone.backend, 'overview');
  await phone.friends.refresh();
  expect(asked).toHaveBeenCalledTimes(1);
  expect(phone.friends.getSnapshot().overview?.backup).toBe(1);
});

test('copies removed while the app opens are counted again', async () => {
  const { friends, save, server } = setup();
  await friends.refresh();
  await save();
  friends.setBackup(true);
  await friends.sync();
  friends.setBackup(false);
  await friends.refresh();
  expect(server.shared.size).toBe(0);
  expect(friends.getSnapshot().overview?.backup).toBe(0);
});

describe('opened without a signal', () => {
  test('knows friends’ places still have to be asked for, until they arrive', async () => {
    const { friends, gate, server } = setup();
    await friends.refresh();
    expect(friends.isBehind()).toBe(false);
    server.pins = [PIN];
    server.online = false;
    await expect(friends.refresh()).rejects.toThrow('offline');
    expect(friends.isBehind()).toBe(true);
    server.online = true;
    await friends.refresh();
    expect(friends.isBehind()).toBe(false);
    expect(gate.getSnapshot().places.map((p) => p.id)).toEqual([PIN_ID]);
  });

  test('the same before anything is known about the account', async () => {
    const { friends, server } = setup();
    server.online = false;
    await expect(friends.refresh()).rejects.toThrow('offline');
    expect(friends.isBehind()).toBe(true);
    server.account = null;
    await friends.refresh();
    expect(friends.isBehind()).toBe(false);
  });

  test('a memory that can’t be sent doesn’t count', async () => {
    const { friends, save, server } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    server.refuse = memoryID;
    friends.share(memoryID, ['ben']);
    await expect(friends.refresh()).rejects.toThrow('refused');
    expect(friends.isBehind()).toBe(false);
  });
});

describe('drawings', () => {
  const doodle = '1.1c.1c;s000101';

  test('go to friends, and follow being changed and removed', async () => {
    const { friends, gate, goTo, save, server } = setup();
    await friends.refresh();
    const { memoryID } = await save();
    friends.share(memoryID, ['ben']);
    await friends.sync();
    // Left out entirely, so memories sent before there were drawings aren't all sent again.
    expect(server.shared.get(memoryID)!.memory).not.toHaveProperty('doodle');
    gate.begin();
    goTo(HERE);
    gate.setDoodle(memoryID, doodle);
    expect(friends.getSnapshot().waiting).toBe(0);
    await friends.sync();
    expect(server.shared.get(memoryID)!.memory.doodle).toBe(doodle);
    gate.setDoodle(memoryID, null);
    await friends.sync();
    expect(server.shared.get(memoryID)!.memory).not.toHaveProperty('doodle');
  });

  test('come back from the backup', async () => {
    const old = setup();
    await old.friends.refresh();
    const { memoryID } = await old.save();
    old.db.run('UPDATE memory SET doodle = ?', [doodle]);
    old.friends.setBackup(true);
    await old.friends.sync();

    const phone = setup(old.server);
    await phone.friends.refresh();
    phone.friends.setBackup(true);
    await phone.friends.sync();
    expect(phone.db.first('SELECT doodle FROM memory WHERE id = ?', [memoryID])).toMatchObject({ doodle });
  });

  test.each([
    ['with the drawing', { ...LEFT, doodle }, doodle],
    ['with rude words on the picture starred out', { ...LEFT, doodle: `${doodle};x000101002s00:shit view` }, `${doodle};x000101002s00:**** view`],
    ['without one from a server that sends none', LEFT, null],
  ])('arrive at a friend’s place %s', async (_, left, expected) => {
    const { friends, gate, goTo, server } = setup();
    server.pins = [PIN];
    server.left = left;
    gate.begin();
    await friends.refresh();
    goTo(HERE);
    await settle();
    expect(gate.memories(PIN_ID)[0]!.doodle).toBe(expected);
  });
});

describe('who a memory is for', () => {
  async function signedIn() {
    const phone = setup();
    await phone.friends.refresh();
    const { memoryID } = await phone.save();
    return { ...phone, memoryID, state: () => phone.friends.shareState(memoryID) };
  }

  test('not sent, sent, then stopping until the server is told', async () => {
    const { friends, server, memoryID, state } = await signedIn();
    expect(state()).toBeNull();
    friends.share(memoryID, ['ana', 'ben']);
    expect(state()).toEqual({ people: ['ana', 'ben'], has: [], removing: [], status: 'waiting' });
    await friends.sync();
    expect(state()).toEqual({ people: ['ana', 'ben'], has: ['ana', 'ben'], removing: [], status: 'sent' });
    server.online = false;
    friends.share(memoryID, ['ana']);
    expect(state()).toEqual({ people: ['ana'], has: ['ana'], removing: ['ben'], status: 'waiting' });
    friends.share(memoryID, []);
    expect(state()).toEqual({ people: [], has: [], removing: ['ana', 'ben'], status: 'stopping' });
    server.online = true;
    await friends.sync();
    expect(state()).toBeNull();
  });

  test('an edit or a friend added offline leaves those who have it as having it', async () => {
    const { friends, gate, server, memoryID, goTo, state } = await signedIn();
    friends.share(memoryID, ['ana']);
    await friends.sync();
    server.online = false;
    gate.begin();
    goTo(HERE);
    gate.setNote(memoryID, 'edited');
    expect(state()).toEqual({ people: ['ana'], has: ['ana'], removing: [], status: 'waiting' });
    friends.share(memoryID, ['ana', 'ben']);
    expect(state()).toEqual({ people: ['ana', 'ben'], has: ['ana'], removing: [], status: 'waiting' });
  });

  test.each(['tooLarge', 'unsupported', 'noRoom'] as const)('says why it can’t be sent: %s', async (problem) => {
    const { friends, server, memoryID, state } = await signedIn();
    if (problem === 'noRoom') server.room = 0;
    else server[problem] = true;
    friends.share(memoryID, ['ben']);
    await friends.sync();
    expect(state()?.status).toBe(problem);
  });

  test('a backup alone is not sharing, and signed out says nothing', async () => {
    const { friends, server, memoryID, state } = await signedIn();
    friends.setBackup(true);
    await friends.sync();
    expect(state()).toBeNull();
    friends.share(memoryID, ['ben']);
    await friends.signOut();
    expect(server.account).toBeNull();
    expect(state()).toBeNull();
  });
});
