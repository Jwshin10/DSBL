import { migrate, migrations } from '../migrations';
import { memoryDb } from '../testing';

const version = (db: ReturnType<typeof memoryDb>) =>
  db.first<{ user_version: number }>('PRAGMA user_version')!.user_version;

test('an empty database reaches the latest version', () => {
  const db = memoryDb();
  expect(version(db)).toBe(migrations.length);
  const tables = db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`);
  expect(tables.map((t) => t.name).sort()).toEqual([
    'assetDecision', 'cardSpot', 'friendPlace', 'ignoredArea', 'memory', 'place', 'setting', 'share',
  ]);
});

test('a database from the previous version keeps its data', () => {
  const db = memoryDb({ migrated: false });
  // Version 1 is the first, so upgrade from it with a stand-in for the next migration.
  migrate(db, migrations.slice(0, 1));
  db.run(`INSERT INTO place (id, latitude, longitude, createdAt) VALUES ('p', 1, 2, 3)`);
  const next = [...migrations.slice(0, 1), 'ALTER TABLE place ADD COLUMN extra TEXT'];
  migrate(db, next);
  expect(version(db)).toBe(2);
  expect(db.first('SELECT id, extra FROM place')).toMatchObject({ id: 'p', extra: null });
});

test('a failing migration changes nothing', () => {
  const db = memoryDb();
  const bad = [...migrations, 'CREATE TABLE extra (id TEXT); SELECT * FROM missing;'];
  expect(() => migrate(db, bad)).toThrow();
  expect(version(db)).toBe(migrations.length);
  expect(db.first(`SELECT name FROM sqlite_master WHERE name = 'extra'`)).toBeNull();
});

test('foreign keys are on', () => {
  const db = memoryDb();
  expect(() =>
    db.run(`INSERT INTO memory (id, kind, capturedAt, timeZoneID, latitude, longitude,
      locationSource, savedAt, placeID) VALUES ('m', 'note', 1, 'UTC', 1, 1, 'userPicked', 1, 'nope')`),
  ).toThrow();
});

test('memories from before drawings have none, and their places keep their seals', () => {
  const db = memoryDb({ migrated: false });
  // As far as seals, without drawings.
  migrate(db, migrations.slice(0, 4));
  db.run(`INSERT INTO place (id, latitude, longitude, createdAt, seal) VALUES ('p', 1, 2, 3, 'cat')`);
  db.run(`INSERT INTO memory (id, kind, capturedAt, timeZoneID, latitude, longitude,
    locationSource, savedAt, placeID) VALUES ('m', 'note', 1, 'UTC', 1, 1, 'userPicked', 1, 'p')`);
  migrate(db);
  expect(db.first('SELECT id, doodle FROM memory')).toMatchObject({ id: 'm', doodle: null });
  expect(db.first('SELECT seal FROM place')).toMatchObject({ seal: 'cat' });
});
