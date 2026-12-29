import { insertMemory } from '@/db/memories';
import { insertPlace } from '@/db/places';
import * as friendsDb from '@/db/friends';
import { memoryDb } from '@/db/testing';
import { setSetting } from '@/db/settings';
import type { Db } from '@/db/types';

import { createFriends, type BackedUpMemory, type Backend } from '../friends';
import { fakes, START } from '../testing';
import { createUnlockGate } from '../unlockGate';

const friendsList = Array.from({ length: 20 }, (_, i) => ({ id: `friend-${i}`, username: `f${i}`, avatar: null, about: 'hello there', since: 1 }));

function setup(opts: { memories: number; places: number; backup: boolean; shared: number; onServer?: number; remote?: number; pins?: number }) {
  const f = fakes();
  const calls: string[] = [];
  let bytes = 0;
  const log = <T,>(name: string, v: T) => {
    calls.push(name);
    bytes += JSON.stringify(v ?? null).length;
    return Promise.resolve(v);
  };
  const remote: BackedUpMemory[] = Array.from({ length: opts.remote ?? 0 }, (_, i) => ({
    id: `r${i}`, place_id: `rp${i % (opts.places || 1)}`, place_name: 'x', latitude: 40 + (i % opts.places) * 0.01, longitude: 1,
    kind: 'photo', captured_at: START, time_zone: 'UTC', heading: null, note: 'n', media_path: `me/r${i}/media.jpg`, thumbnail_path: `me/r${i}/thumbnail.jpg`,
    details: { saved_at: START, latitude: 40 + (i % opts.places) * 0.01, longitude: 1, accuracy: 5, source: 'currentLocation', asset: null, place_created_at: START },
    people: [],
  }));
  const pins = Array.from({ length: opts.pins ?? 0 }, (_, i) => ({ owner: { id: 'friend-1', username: 'f1' }, placeID: `q${i}`, name: 'n', latitude: 1 + i * 0.01, longitude: 1, memoryCount: 2 }));
  const backend: Backend = {
    configured: true,
    account: async () => (calls.push('account(local)'), 'me'),
    sendCode: async () => 'sent', verifyCode: async () => 'me', signInWithPassword: async () => 'me',
    signOut: async () => undefined, deleteAccount: async () => undefined,
    overview: () => log('overview', { username: 'me', friends: friendsList, incoming: [], outgoing: [], blocked: [], backup: opts.onServer ?? 0 }),
    setUsername: async () => 'ok', setAvatar: async () => undefined, setAbout: async () => undefined,
    requestFriend: async () => 'sent', answerFriend: async () => undefined, removeFriend: async () => undefined,
    block: async () => undefined, unblock: async () => undefined, nearby: async () => [], stopNearby: async () => undefined,
    upload: (path) => log('upload', path) as unknown as Promise<void>,
    save: (m) => log('save', m) as unknown as Promise<void>,
    backup: () => log('backup', remote),
    remove: async () => void calls.push('remove'),
    friendPlaces: () => log('friendPlaces', pins),
    openFriendPlace: async () => [], hideFriendPlace: async () => undefined, report: async () => undefined,
    download: async (p) => (calls.push('download'), `file:///c/${p}`),
    clearDownloads: () => undefined,
  };
  const db: Db = f.db;
  db.transaction(() => {
    for (let p = 0; p < opts.places; p++) insertPlace(db, { id: `p${p}`, name: 'n', latitude: p * 0.01, longitude: 0, createdAt: START });
    for (let i = 0; i < opts.memories; i++) {
      insertMemory(db, {
        id: `m${i}`, kind: 'photo', capturedAt: START, timeZoneID: 'UTC', latitude: 0, longitude: 0, horizontalAccuracy: 5,
        locationSource: 'currentLocation', heading: null, note: 'a note about this memory', mediaFilename: `m${i}.jpg`,
        thumbnailFilename: `t${i}.jpg`, sourceAssetID: null, savedAt: START, placeID: `p${i % opts.places}`, doodle: null,
      });
      if (i < opts.shared) friendsDb.setSharePeople(db, 'me', `m${i}`, [`friend-${i % 3}`]);
    }
    setSetting(db, 'friends', { username: 'me', friends: friendsList, incoming: [], outgoing: [], blocked: [], backup: opts.onServer ?? 0, accountID: 'me' });
    if (opts.backup) setSetting(db, 'backup', { accountID: 'me', restoring: false });
  });
  let gate: ReturnType<typeof createUnlockGate>;
  const rows = { n: 0 };
  const counted: Db = { ...db, all: <T,>(s: string, p?: never) => { const r = db.all<T>(s, p); rows.n += r.length; return r; } };
  const friends = createFriends({ db: counted, backend, media: f.media, onPlaces: () => gate.reload(), onRestored: () => undefined });
  gate = createUnlockGate({ ...f, db: counted, friendContent: friends.friendContent });
  gate.begin();
  gate.onFix({ latitude: 0, longitude: 0, accuracy: 5, timestamp: f.clock.at });
  const reset = () => { calls.length = 0; bytes = 0; rows.n = 0; };
  const tally = () => calls.reduce((m, c) => m.set(c, (m.get(c) ?? 0) + 1), new Map<string, number>());
  const show = async (label: string, work: () => unknown) => {
    reset();
    const t = performance.now();
    await work();
    process.stdout.write(`${label}: ${(performance.now() - t).toFixed(1)}ms rows=${rows.n} bytes=${bytes} ${JSON.stringify([...tally()])}\n`);
  };
  return { ...f, db, friends, gate, show, backend };
}

test('flows', async () => {
  for (const [label, o] of [
    ['nothing shared', { memories: 2000, places: 500, backup: false, shared: 0, pins: 100 }],
    ['1000 shared', { memories: 2000, places: 500, backup: false, shared: 1000, pins: 100 }],
    ['new phone, backup not restored', { memories: 0, places: 1, backup: false, shared: 0, onServer: 50 }],
  ] as const) {
    process.stdout.write(`--- ${label}\n`);
    const s = setup(o);
    await s.show('first refresh', () => s.friends.refresh().catch(() => undefined));
    await s.show('second refresh', () => s.friends.refresh());
    await s.show('friends poll x10', async () => { for (let i = 0; i < 10; i++) await s.friends.refreshOverview(); });
    await s.show('retry', () => s.friends.retry());
  }
}, 60_000);

test('restore', async () => {
  for (const n of [500, 2000]) {
    const s = setup({ memories: 0, places: Math.floor(n / 4), backup: true, shared: 0, remote: n });
    setSetting(s.db, 'backup', { accountID: 'me', restoring: true });
    let reloads = 0;
    s.gate.subscribe(() => reloads++);
    await s.show(`restore ${n}`, () => s.friends.sync());
    process.stdout.write(`gate publishes ${reloads}\n`);
  }
}, 120_000);
