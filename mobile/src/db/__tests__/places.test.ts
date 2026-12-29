import { insertPlace, placeSummaries, setPlaceSeal } from '../places';
import { migrate, migrations } from '../migrations';
import { memoryDb } from '../testing';

test('a place from before seals has none, and keeps the one chosen later', () => {
  const db = memoryDb({ migrated: false });
  migrate(db, migrations.slice(0, 3));
  insertPlace(db, { id: 'p', latitude: 1, longitude: 2, name: 'Pier', createdAt: 3 });
  migrate(db);
  expect(placeSummaries(db)).toMatchObject([{ name: 'Pier', seal: null }]);
  setPlaceSeal(db, 'p', 'cat');
  expect(placeSummaries(db)[0]!.seal).toBe('cat');
  setPlaceSeal(db, 'p', null);
  expect(placeSummaries(db)[0]!.seal).toBeNull();
});

test('summaries count each place\'s own memories, empty places included, in order of ID', () => {
  const db = memoryDb();
  for (const id of ['c', 'a', 'b']) insertPlace(db, { id, latitude: 1, longitude: 2, name: null, createdAt: 3 });
  for (const [id, placeID] of [['1', 'c'], ['2', 'c'], ['3', 'a']] as const) {
    db.run(
      `INSERT INTO memory (id, kind, capturedAt, timeZoneID, latitude, longitude, locationSource, savedAt, placeID)
       VALUES (?, 'note', 0, 'UTC', 1, 2, 'userPicked', 0, ?)`,
      [id, placeID],
    );
  }
  expect(placeSummaries(db).map((p) => [p.id, p.memoryCount])).toEqual([['a', 1], ['b', 0], ['c', 2]]);
});
