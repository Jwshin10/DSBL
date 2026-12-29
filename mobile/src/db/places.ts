import type { Coordinate, LockedPlace, Place, Seal } from '@/core/types';

import type { Db } from './types';

export function allPlaces(db: Db): Place[] {
  return db.all<Place>('SELECT * FROM place');
}

export function getPlace(db: Db, id: string): Place | null {
  return db.first<Place>('SELECT * FROM place WHERE id = ?', [id]);
}

/** What screens may know about any place: nothing about its content. */
export function placeSummaries(db: Db): LockedPlace[] {
  // Counted from the index alone: joining read every memory's row, notes and drawings included.
  return db
    .all<{ id: string; name: string | null; latitude: number; longitude: number; seal: Seal | null; n: number }>(
      `SELECT p.id, p.name, p.latitude, p.longitude, p.seal,
       (SELECT COUNT(*) FROM memory WHERE placeID = p.id) AS n FROM place p ORDER BY p.id`,
    )
    .map((r) => ({
      id: r.id,
      name: r.name,
      coordinate: { latitude: r.latitude, longitude: r.longitude },
      memoryCount: r.n,
      seal: r.seal,
    }));
}

export function insertPlace(
  db: Db,
  place: Coordinate & { id: string; name: string | null; createdAt: number },
): void {
  db.run('INSERT INTO place (id, latitude, longitude, name, createdAt) VALUES (?, ?, ?, ?, ?)', [
    place.id,
    place.latitude,
    place.longitude,
    place.name,
    place.createdAt,
  ]);
}

export function setPlaceName(db: Db, id: string, name: string | null): void {
  db.run('UPDATE place SET name = ? WHERE id = ?', [name, id]);
}

export function setPlaceSeal(db: Db, id: string, seal: Seal | null): void {
  db.run('UPDATE place SET seal = ? WHERE id = ?', [seal, id]);
}

type PlaceTime = 'firstReturnAt' | 'lastOpenedAt' | 'lastNotifiedAt' | 'lastExitAt';

export function setPlaceTime(db: Db, id: string, field: PlaceTime, at: number): void {
  db.run(`UPDATE place SET ${field} = ? WHERE id = ?`, [at, id]);
}

export function deletePlace(db: Db, id: string): void {
  db.run('DELETE FROM place WHERE id = ?', [id]);
}

export function deleteEmptyPlaces(db: Db): void {
  db.run('DELETE FROM place WHERE id NOT IN (SELECT placeID FROM memory)');
}
