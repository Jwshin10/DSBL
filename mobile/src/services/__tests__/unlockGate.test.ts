import { offset } from '@/core/geo';
import { tuning } from '@/core/tuning';
import { atSpot } from '@/core/unlock';
import { getSetting } from '@/db/settings';

import { saveMemory } from '../saveMemory';
import { fakes, START } from '../testing';
import { createUnlockGate, LockedError } from '../unlockGate';

const park = { latitude: 40.8, longitude: -73.97 };

async function setup() {
  const f = fakes();
  const gate = createUnlockGate(f);
  const fixAt = (metres: number, accuracy = 10) => {
    f.clock.at += 1000;
    gate.onFix({ ...offset(park, metres, 90), accuracy, timestamp: f.clock.at });
  };
  const save = (at = park, note = 'secret') =>
    saveMemory(f, {
      kind: 'photo', capturedAt: START - 5000, at, locationSource: 'photoMetadata', note,
      media: { kind: 'photo', uri: 'x' },
    });
  gate.begin();
  return { f, gate, fixAt, save };
}

test('a locked place carries no content', async () => {
  const { gate, save, fixAt } = await setup();
  await save();
  fixAt(500);
  const [place] = gate.getSnapshot().places;
  expect(Object.keys(place!).sort()).toEqual([
    'coordinate', 'distance', 'fetched', 'friend', 'id', 'memoryCount', 'name', 'near', 'open', 'seal',
  ]);
  expect(JSON.stringify(gate.getSnapshot())).not.toContain('secret');
});

test('content comes out only while the place is open', async () => {
  const { gate, save, fixAt } = await setup();
  const { placeID, memoryID } = await save();
  fixAt(500);
  expect(() => gate.memories(placeID)).toThrow(LockedError);
  expect(() => gate.setNote(memoryID, 'x')).toThrow(LockedError);
  expect(() => gate.deleteMemory(memoryID)).toThrow(LockedError);
  fixAt(5);
  expect(gate.memories(placeID)[0]!.note).toBe('secret');
  fixAt(200);
  fixAt(200);
  expect(gate.isOpen(placeID)).toBe(true);
  fixAt(200);
  expect(() => gate.memories(placeID)).toThrow(LockedError);
});

test('going to the background locks, and coming back checks again', async () => {
  const { gate, save, fixAt } = await setup();
  const { placeID } = await save();
  fixAt(0);
  expect(gate.isOpen(placeID)).toBe(true);
  gate.end();
  expect(gate.isOpen(placeID)).toBe(false);
  fixAt(0);
  expect(gate.isOpen(placeID)).toBe(false);
  gate.begin();
  expect(gate.isOpen(placeID)).toBe(false);
  fixAt(0);
  expect(gate.isOpen(placeID)).toBe(true);
});

test('approximate location opens nothing', async () => {
  const { gate, save, fixAt } = await setup();
  const { placeID } = await save();
  gate.setPrecise(false);
  fixAt(0);
  expect(gate.isOpen(placeID)).toBe(false);
  expect(gate.getSnapshot().status).toBe('approximate');
});

test('a memory saved where you stand opens at once, without counting as a return', async () => {
  const { f, gate, save, fixAt } = await setup();
  const returns: string[][] = [];
  gate.onReturn((ids) => returns.push(ids));
  fixAt(0);
  const { placeID } = await save();
  gate.reload();
  expect(gate.isOpen(placeID)).toBe(true);
  expect(returns).toEqual([]);
  for (let i = 0; i < 3; i++) fixAt(300);
  fixAt(5);
  expect(returns).toEqual([[placeID]]);
  expect(f.db.first('SELECT firstReturnAt FROM place')).toMatchObject({ firstReturnAt: f.clock.at });
});

test('within 100 m a place can be seen but not opened', async () => {
  const { f, gate, save, fixAt } = await setup();
  const { placeID } = await save();
  const seen = () => gate.getSnapshot().places.map((p) => [p.near, p.open])[0];
  fixAt(101);
  expect(seen()).toEqual([false, false]);
  fixAt(99);
  expect(seen()).toEqual([true, false]);
  expect(() => gate.memories(placeID)).toThrow(LockedError);
  expect(JSON.stringify(gate.getSnapshot())).not.toContain('secret');
  fixAt(9);
  expect(seen()).toEqual([false, true]);
  // Too rough to say, and too old.
  for (let i = 0; i < 3; i++) fixAt(20);
  fixAt(20, 60);
  expect(seen()).toEqual([false, false]);
  fixAt(20);
  expect(seen()).toEqual([true, false]);
  f.clock.at += 20_000;
  gate.tick();
  expect(seen()).toEqual([false, false]);
});

test('stepping out and back in is one return, going away and back is another', async () => {
  const { f, gate, save, fixAt } = await setup();
  await save();
  f.clock.at += 400 * 86_400_000;
  const returns: string[][] = [];
  gate.onReturn((ids) => returns.push(ids));
  const leaveTo = (metres: number) => {
    for (let i = 0; i < 3; i++) fixAt(metres);
    expect(gate.getSnapshot().places[0]!.open).toBe(false);
  };
  fixAt(0);
  leaveTo(20);
  fixAt(0);
  expect(returns).toHaveLength(1);
  leaveTo(200);
  fixAt(0);
  leaveTo(20);
  fixAt(0);
  expect(returns).toHaveLength(2);
});

test('opening the app again without leaving is not another return, even after it was closed', async () => {
  const { f, gate, save, fixAt } = await setup();
  await save();
  f.clock.at += 30 * 86_400_000;
  let returns = 0;
  gate.onReturn(() => void returns++);
  gate.begin();
  fixAt(0);
  expect(returns).toBe(1);
  for (let i = 0; i < 3; i++) {
    gate.end();
    f.clock.at += 3_600_000;
    gate.begin();
    fixAt(0);
  }
  expect(returns).toBe(1);
  // The app was closed in between.
  const next = createUnlockGate(f);
  next.onReturn(() => void returns++);
  next.begin();
  next.onFix({ ...park, accuracy: 10, timestamp: (f.clock.at += 1000) });
  expect(returns).toBe(1);
  next.end();
  f.clock.at += 13 * 3_600_000;
  next.begin();
  next.onFix({ ...park, accuracy: 10, timestamp: (f.clock.at += 1000) });
  expect(returns).toBe(2);
});

test('reports why nothing opens', async () => {
  const { f, gate, fixAt } = await setup();
  expect(gate.getSnapshot().status).toBe('searching');
  fixAt(0, 300);
  expect(gate.getSnapshot().status).toBe('searching');
  f.clock.at += 15_000;
  fixAt(0, 300);
  expect(gate.getSnapshot().status).toBe('inaccurate');
  fixAt(0, 10);
  expect(gate.getSnapshot().status).toBe('ready');
  f.clock.at += 20_000;
  gate.tick();
  expect(gate.getSnapshot().status).toBe('searching');
});

test('deleting the last memory removes the place and its files', async () => {
  const { f, gate, save, fixAt } = await setup();
  const { memoryID } = await save();
  fixAt(0);
  gate.deleteMemory(memoryID);
  expect(gate.getSnapshot().places).toEqual([]);
  expect(f.media.files.size).toBe(0);
});

test('what was just saved can be discarded while locked, leaving the rest', async () => {
  const { f, gate, save, fixAt } = await setup();
  const kept = await save();
  const first = await save();
  const second = await save();
  fixAt(900);
  const files = f.media.files.size;
  gate.discardJustSaved([first.memoryID, second.memoryID]);
  expect(f.db.all('SELECT id FROM memory')).toEqual([{ id: kept.memoryID }]);
  expect(f.media.files.size).toBe(files / 3);
  expect(gate.getSnapshot().places).toHaveLength(1);
  gate.discardJustSaved([kept.memoryID]);
  expect(gate.getSnapshot().places).toEqual([]);
  expect(f.media.files.size).toBe(0);
});

test('a locked place can be deleted unseen', async () => {
  const { f, gate, save, fixAt } = await setup();
  const { placeID } = await save();
  await save();
  fixAt(900);
  gate.deletePlace(placeID);
  expect(gate.getSnapshot().places).toEqual([]);
  expect(f.media.files.size).toBe(0);
  expect(f.db.first<{ n: number }>('SELECT COUNT(*) AS n FROM memory')!.n).toBe(0);
});

describe('correcting a location', () => {
  test('from anywhere for 24 hours, without showing content', async () => {
    const { f, gate, save, fixAt } = await setup();
    const { memoryID } = await save();
    fixAt(5000);
    expect(gate.correctable()).toHaveLength(1);
    expect(JSON.stringify(gate.correctable())).not.toContain('secret');
    gate.moveMemories([memoryID], offset(park, 30, 0), 'New spot');
    // The old place held only this memory, so it is replaced rather than joined.
    const [place] = gate.getSnapshot().places;
    expect(gate.getSnapshot().places).toHaveLength(1);
    expect(place!.name).toBe('New spot');
    f.clock.at += 86_400_001;
    expect(gate.correctable()).toEqual([]);
    expect(() => gate.moveMemories([memoryID], park, null)).toThrow(LockedError);
  });
  test('memories saved together are corrected together', async () => {
    const { f, gate, save } = await setup();
    await save();
    await save();
    f.clock.at += 3_600_000;
    await save();
    const groups = gate.correctable();
    expect(groups.map((g) => g.ids.length)).toEqual([1, 2]);
    // One memory stays, so a small move joins its place again and a big one doesn't.
    gate.moveMemories(groups[1]!.ids, offset(park, 200, 0), null);
    expect(gate.getSnapshot().places.map((p) => p.memoryCount).sort()).toEqual([1, 2]);
    // The whole place moves a little: nothing stays to pull it back.
    gate.moveMemories(groups[0]!.ids, offset(park, 5, 0), 'Moved');
    expect(gate.getSnapshot().places.map((p) => p.name)).toContain('Moved');
  });
  test('a name the user typed moves along with the whole place', async () => {
    const { f, gate, save } = await setup();
    const names = () => gate.getSnapshot().places.map((p) => p.name).sort();
    const { memoryID, placeID } = await save();
    gate.renamePlace(placeID, 'Home');
    gate.moveMemories([memoryID], offset(park, 200, 0), null);
    expect(names()).toEqual(['Home']);
    // Again, now that it is another place.
    gate.moveMemories([memoryID], offset(park, 400, 0), 'Found by searching');
    expect(names()).toEqual(['Home']);
    expect(getSetting(f.db, 'namedPlaces')).toEqual([gate.getSnapshot().places[0]!.id]);
    // One of two leaves, so the name stays behind with the other.
    await save(offset(park, 400, 0));
    gate.moveMemories([memoryID], park, 'New spot');
    expect(names()).toEqual(['Home', 'New spot']);
  });
  test('a seal shows on a locked place and moves along with the whole place', async () => {
    const { gate, save } = await setup();
    const { memoryID, placeID } = await save();
    gate.setSeal(placeID, 'leaf');
    expect(gate.getSnapshot().places).toMatchObject([{ open: false, seal: 'leaf' }]);
    gate.moveMemories([memoryID], offset(park, 200, 0), null);
    expect(gate.getSnapshot().places).toMatchObject([{ seal: 'leaf' }]);
  });
  test('moving next to another place joins it', async () => {
    const { gate, save } = await setup();
    const a = await save();
    const b = await save(offset(park, 500, 0));
    gate.moveMemories([b.memoryID], offset(park, 5, 0), null);
    expect(gate.getSnapshot().places).toMatchObject([{ id: a.placeID, memoryCount: 2 }]);
  });
});

test('a new fix reads nothing from the database unless something was written', async () => {
  const { f, gate, save, fixAt } = await setup();
  const { placeID } = await save();
  gate.reload();
  fixAt(5);
  fixAt(4);
  const read = jest.spyOn(f.db, 'all');
  gate.memories(placeID);
  read.mockClear();
  fixAt(3);
  expect(gate.memories(placeID)[0]!.note).toBe('secret');
  expect(read).not.toHaveBeenCalled();
  f.db.run('UPDATE memory SET note = ?', ['changed']);
  expect(gate.memories(placeID)[0]!.note).toBe('changed');
});

test('a drawing is shown and changed only while the place is open', async () => {
  const { gate, save, fixAt } = await setup();
  const { placeID, memoryID } = await save();
  const doodle = '1.1c.1c;s000101';
  fixAt(500);
  expect(() => gate.setDoodle(memoryID, doodle)).toThrow(LockedError);
  fixAt(0);
  expect(gate.memories(placeID)[0]!.doodle).toBeNull();
  const changed = jest.fn();
  gate.subscribe(changed);
  gate.setDoodle(memoryID, doodle);
  expect(changed).toHaveBeenCalled();
  expect(gate.memories(placeID)[0]!.doodle).toBe(doodle);
  expect(JSON.stringify(gate.getSnapshot())).not.toContain(doodle);
  gate.setDoodle(memoryID, 'scribble');
  expect(gate.memories(placeID)[0]!.doodle).toBeNull();
  gate.setDoodle(memoryID, doodle);
  gate.setDoodle(memoryID, null);
  expect(gate.memories(placeID)[0]!.doodle).toBeNull();
});

describe('editing what was just saved', () => {
  const doodle = '1.1c.1c;s000101';

  test('gives the content for a few minutes, locked or not, and never after', async () => {
    const { f, gate, save, fixAt } = await setup();
    const { memoryID } = await save();
    fixAt(500);
    expect(gate.justSaved(memoryID)).toMatchObject({ id: memoryID, note: 'secret', doodle: null, from: null });
    expect(JSON.stringify(gate.getSnapshot())).not.toContain('secret');
    expect(gate.justSaved('nothing')).toBeNull();
    const saved = f.clock.at;
    f.clock.at = saved + tuning.editAfterSave;
    expect(gate.justSaved(memoryID)).toBeNull();
    // Not even where it was saved: an open place shows it the usual way.
    fixAt(0);
    expect(gate.justSaved(memoryID)).toBeNull();
    // Nor by turning the clock back.
    f.clock.at = saved - tuning.editAfterSave - 1000;
    expect(gate.justSaved(memoryID)).toBeNull();
  });

  test('stores the words and the drawing from anywhere, by the usual rules', async () => {
    const { f, gate, save, fixAt } = await setup();
    const { placeID, memoryID } = await save();
    fixAt(500);
    const changed = jest.fn();
    gate.subscribe(changed);
    gate.editJustSaved(memoryID, { note: '  new words  ', doodle });
    expect(changed).toHaveBeenCalled();
    expect(gate.justSaved(memoryID)).toMatchObject({ note: 'new words', doodle });
    // Writing opens nothing.
    expect(() => gate.memories(placeID)).toThrow(LockedError);
    gate.editJustSaved(memoryID, { note: '  ', doodle: 'scribble' });
    expect(gate.justSaved(memoryID)).toMatchObject({ note: null, doodle: null });
    // Still allowed after the picture is no longer shown, for an editor left open.
    f.clock.at += tuning.correctionWindow - 60_000;
    gate.editJustSaved(memoryID, { note: 'late', doodle });
    expect(f.db.first('SELECT note, doodle FROM memory')).toEqual({ note: 'late', doodle });
  });

  test('a note keeps its text', async () => {
    const { f, gate } = await setup();
    const { memoryID } = await saveMemory(f, {
      kind: 'note', capturedAt: START, at: park, locationSource: 'currentLocation', note: 'only words',
    });
    gate.editJustSaved(memoryID, { note: ' ', doodle });
    expect(gate.justSaved(memoryID)).toMatchObject({ note: 'only words', doodle });
  });

  test('an older memory stays locked away', async () => {
    const { f, gate, save, fixAt } = await setup();
    const { memoryID } = await save();
    f.clock.at += tuning.correctionWindow + 1;
    fixAt(500);
    expect(gate.justSaved(memoryID)).toBeNull();
    expect(() => gate.editJustSaved(memoryID, { note: 'x', doodle })).toThrow(LockedError);
    expect(() => gate.editJustSaved('nothing', { note: 'x', doodle })).toThrow(LockedError);
    expect(f.db.first('SELECT note, doodle FROM memory')).toEqual({ note: 'secret', doodle: null });
    fixAt(0);
    gate.editJustSaved(memoryID, { note: 'x', doodle });
    expect(f.db.first('SELECT note, doodle FROM memory')).toEqual({ note: 'x', doodle });
  });
});

test('at the spot with a rough fix, it is checking until the fallback accuracy opens it', async () => {
  const { gate, save, fixAt } = await setup();
  await save();
  const place = () => gate.getSnapshot().places[0]!;
  fixAt(14, 18);
  expect(atSpot(place())).toBe(false);
  fixAt(5, 18);
  expect([atSpot(place()), place().open]).toEqual([true, false]);
  for (let i = 0; i < tuning.fallbackAfter / 1000; i++) fixAt(5, 18);
  expect([atSpot(place()), place().open]).toEqual([false, true]);
});
