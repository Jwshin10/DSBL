import { deletePlace, insertPlace, setPlaceName } from '../places';
import { remember } from '../remember';
import { memoryDb } from '../testing';
import type { Table } from '../types';

function counted() {
  const db = memoryDb();
  const read = jest.fn(() => db.all('SELECT * FROM setting').length);
  return { db, read, value: remember(db, ['setting'], read) };
}
const add = 'INSERT INTO setting (key, value) VALUES (?, ?)';

test('reads again only after a write', () => {
  const { db, read, value } = counted();
  expect([value(), value()]).toEqual([0, 0]);
  expect(read).toHaveBeenCalledTimes(1);
  db.run(add, ['a', '1']);
  expect([value(), value()]).toEqual([1, 1]);
  expect(read).toHaveBeenCalledTimes(2);
});

test('writes to other tables change nothing, however they are written', () => {
  const { db, read, value } = counted();
  value();
  insertPlace(db, { id: 'p', latitude: 1, longitude: 2, name: null, createdAt: 0 });
  setPlaceName(db, 'p', 'Pier');
  deletePlace(db, 'p');
  value();
  expect(read).toHaveBeenCalledTimes(1);
  expect(db.writes(['place'])).toBe(db.writes(['setting']) + 3);
  db.run('INSERT OR IGNORE INTO setting (key, value) VALUES (?, ?)', ['a', '1']);
  db.exec("UPDATE setting SET value = '2'");
  expect(value()).toBe(1);
});

test('knows every table by its exact name', () => {
  const { db } = counted();
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((t) => t.name);
  for (const table of tables) {
    const before = db.writes([table as Table]);
    db.run(`DELETE FROM ${table}`);
    expect(db.writes([table as Table])).toBe(before + 1);
  }
  expect(tables.sort()).toEqual([
    'assetDecision', 'cardSpot', 'friendPlace', 'ignoredArea', 'memory', 'place', 'setting', 'share',
  ] satisfies Table[]);
});

test('forgets what it read in a transaction that was undone', () => {
  const { db, value } = counted();
  expect(() =>
    db.transaction(() => {
      db.run(add, ['a', '1']);
      expect(value()).toBe(1);
      throw new Error('undo');
    }),
  ).toThrow('undo');
  expect(value()).toBe(0);
});
