import { remember } from '../remember';
import { memoryDb } from '../testing';

function counted() {
  const db = memoryDb();
  const read = jest.fn(() => db.all('SELECT * FROM setting').length);
  return { db, read, value: remember(db, read) };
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
