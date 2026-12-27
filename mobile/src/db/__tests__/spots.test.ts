import { deleteMemory } from '../memories';
import { getSpots, keepSpots } from '../spots';
import { memoryDb } from '../testing';

test('a card keeps its first spot until its memory is deleted', () => {
  const db = memoryDb();
  db.run(`INSERT INTO place (id, latitude, longitude, createdAt) VALUES ('p', 1, 2, 3)`);
  db.run(`INSERT INTO memory (id, kind, capturedAt, timeZoneID, latitude, longitude,
    locationSource, savedAt, placeID) VALUES ('m', 'note', 1, 'UTC', 1, 1, 'userPicked', 1, 'p')`);
  keepSpots(db, new Map([['m', { heading: 10, tilt: 24 }], ['friend', { heading: 5, tilt: 0 }]]));
  keepSpots(db, new Map([['m', { heading: 300, tilt: 0 }]]));
  expect(getSpots(db, ['m', 'unknown'])).toEqual(new Map([['m', { heading: 10, tilt: 24 }]]));
  expect(getSpots(db, []).size).toBe(0);
  deleteMemory(db, 'm');
  expect([...getSpots(db, ['m', 'friend']).keys()]).toEqual(['friend']);
});
