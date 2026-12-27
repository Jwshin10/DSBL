import { boxAround, distance } from '@/core/geo';
import type { Coordinate, Decision, FoundAsset } from '@/core/types';

import type { Db } from './types';

const FIELDS =
  'assetID, kind, capturedAt, latitude, longitude, durationMs, pixelWidth, pixelHeight';

/** Records new finds. Assets already answered, or already waiting, are left as they are. */
export function addPending(db: Db, assets: readonly FoundAsset[], now: number): number {
  return db.transaction(() =>
    assets.reduce(
      (added, a) =>
        added +
        db.run(
          `INSERT OR IGNORE INTO assetDecision (${FIELDS}, decision, decidedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
          [
            a.assetID, a.kind, a.capturedAt, a.latitude, a.longitude, a.durationMs,
            a.pixelWidth, a.pixelHeight, now,
          ],
        ),
      0,
    ),
  );
}

/** Waiting photos taken since `from`, and undated ones. Newest first. */
export function pendingAssets(db: Db, from = 0): FoundAsset[] {
  return db.all<FoundAsset>(
    `SELECT ${FIELDS} FROM assetDecision
     WHERE decision = 'pending' AND (capturedAt IS NULL OR capturedAt >= ?)
     ORDER BY capturedAt DESC`,
    [from],
  );
}

/** Waiting photos taken before `before`, within `metres` of a spot. */
export function pendingNear(db: Db, at: Coordinate, metres: number, before: number): FoundAsset[] {
  const box = boxAround(at, metres);
  return db
    .all<FoundAsset & Coordinate>(
      `SELECT ${FIELDS} FROM assetDecision
       WHERE decision = 'pending' AND latitude BETWEEN ? AND ?
         AND (? IS NULL OR longitude BETWEEN ? AND ?) AND capturedAt < ?`,
      [box.south, box.north, box.west, box.west, box.east, before],
    )
    .filter((a) => distance(a, at) <= metres);
}

/** Which of these are still waiting for an answer. */
export function stillPending(db: Db, ids: readonly string[]): string[] {
  return ids.filter((id) =>
    db.first(`SELECT 1 AS yes FROM assetDecision WHERE assetID = ? AND decision = 'pending'`, [id]),
  );
}

/** Photos near a time, whatever was decided about them, for the "Where was this?" hint. */
export function assetsBetween(db: Db, from: number, to: number): FoundAsset[] {
  return db.all<FoundAsset>(
    `SELECT ${FIELDS} FROM assetDecision
     WHERE capturedAt BETWEEN ? AND ? AND latitude IS NOT NULL`,
    [from, to],
  );
}

export function knownAssets(db: Db, ids: readonly string[]): Set<string> {
  if (ids.length === 0) return new Set();
  const rows = db.all<{ assetID: string }>(
    `SELECT assetID FROM assetDecision WHERE assetID IN (${ids.map(() => '?').join(', ')})`,
    [...ids],
  );
  return new Set(rows.map((r) => r.assetID));
}

export function decide(
  db: Db,
  ids: readonly string[],
  decision: Decision,
  now: number,
  kind: 'photo' | 'video' = 'photo',
): void {
  for (const id of ids) {
    db.run(
      `INSERT INTO assetDecision (assetID, kind, decision, decidedAt) VALUES (?, ?, ?, ?)
       ON CONFLICT(assetID) DO UPDATE SET decision = excluded.decision, decidedAt = excluded.decidedAt`,
      [id, kind, decision, now],
    );
  }
}

/** Forgets pending photos that are no longer in the library. Answers are kept. */
export function dropPending(db: Db, ids: readonly string[]): void {
  db.transaction(() => {
    for (const id of ids) {
      db.run(`DELETE FROM assetDecision WHERE assetID = ? AND decision = 'pending'`, [id]);
    }
  });
}
