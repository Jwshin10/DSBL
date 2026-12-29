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
