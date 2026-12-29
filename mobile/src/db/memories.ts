import type { LocationSource, MemoryKind } from '@/core/types';

import type { Db } from './types';

/**
 * Memory content. Only `unlockGate`, `saveMemory`, `friends` and `restore` (sharing and backup) and
 * file clean-up may import this: ESLint stops screens from doing so (see eslint.config.js).
 */
export type MemoryRow = {
  id: string;
  kind: MemoryKind;
  capturedAt: number;
  timeZoneID: string;
  latitude: number;
  longitude: number;
  horizontalAccuracy: number | null;
  locationSource: LocationSource;
  heading: number | null;
  note: string | null;
  mediaFilename: string | null;
  thumbnailFilename: string | null;
  sourceAssetID: string | null;
  savedAt: number;
  placeID: string;
  /** What was drawn on it, as the text in `core/doodle.ts`. */
  doodle: string | null;
};

const COLUMNS = [
  'id', 'kind', 'capturedAt', 'timeZoneID', 'latitude', 'longitude', 'horizontalAccuracy',
  'locationSource', 'heading', 'note', 'mediaFilename', 'thumbnailFilename', 'sourceAssetID',
  'savedAt', 'placeID', 'doodle',
] as const satisfies readonly (keyof MemoryRow)[];

export function insertMemory(db: Db, row: MemoryRow): void {
  db.run(
    `INSERT INTO memory (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`,
    COLUMNS.map((c) => row[c]),
  );
}

export function getMemory(db: Db, id: string): MemoryRow | null {
  return db.first<MemoryRow>('SELECT * FROM memory WHERE id = ?', [id]);
}

export const allMemories = (db: Db) => db.all<MemoryRow>('SELECT * FROM memory');

/** The memories this account shares or backs up, without reading all the others. */
export const sharedMemories = (db: Db, accountID: string) =>
  db.all<MemoryRow>('SELECT * FROM memory WHERE id IN (SELECT memoryID FROM share WHERE accountID = ?)', [accountID]);

export const memoryCount = (db: Db) => db.first<{ n: number }>('SELECT COUNT(*) AS n FROM memory')!.n;

export function memoriesAt(db: Db, placeID: string): MemoryRow[] {
  return db.all<MemoryRow>('SELECT * FROM memory WHERE placeID = ? ORDER BY capturedAt', [placeID]);
}

export function setNote(db: Db, id: string, note: string | null): void {
  db.run('UPDATE memory SET note = ? WHERE id = ?', [note, id]);
}

export function setDoodle(db: Db, id: string, code: string | null): void {
  db.run('UPDATE memory SET doodle = ? WHERE id = ?', [code, id]);
}

export function moveMemory(
  db: Db,
  id: string,
  to: { latitude: number; longitude: number; placeID: string },
): void {
  db.run(
    `UPDATE memory SET latitude = ?, longitude = ?, placeID = ?, horizontalAccuracy = NULL,
     locationSource = 'userPicked' WHERE id = ?`,
    [to.latitude, to.longitude, to.placeID, id],
  );
}

export function deleteMemory(db: Db, id: string): void {
  db.run('DELETE FROM memory WHERE id = ?', [id]);
}

/** Newest save per place, for the arrival rules. */
export function lastSavedAt(db: Db, placeID: string): number {
  return (
    db.first<{ at: number | null }>('SELECT MAX(savedAt) AS at FROM memory WHERE placeID = ?', [
      placeID,
    ])?.at ?? 0
  );
}

type Files = Pick<MemoryRow, 'mediaFilename' | 'thumbnailFilename'>;

export function filesAt(db: Db, placeID: string): string[] {
  return memoriesAt(db, placeID).flatMap(filesOf);
}

/** The same for every place at once. */
export function lastSaves(db: Db): Map<string, number> {
  const rows = db.all<{ placeID: string; at: number }>('SELECT placeID, MAX(savedAt) AS at FROM memory GROUP BY placeID');
  return new Map(rows.map((r) => [r.placeID, r.at]));
}

export function filesOf(row: Files): string[] {
  return [row.mediaFilename, row.thumbnailFilename].filter((f) => f !== null);
}

export function allFiles(db: Db): string[] {
  return db
    .all<Files>('SELECT mediaFilename, thumbnailFilename FROM memory WHERE mediaFilename IS NOT NULL')
    .flatMap(filesOf);
}

/** Enough to correct a fresh memory's location without describing it. */
export function savedSince(
  db: Db,
  since: number,
): { id: string; savedAt: number; placeID: string; latitude: number; longitude: number }[] {
  return db.all(
    `SELECT id, savedAt, placeID, latitude, longitude FROM memory
     WHERE savedAt > ? ORDER BY savedAt DESC`,
    [since],
  );
}
