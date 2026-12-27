import type { Direction } from '@/core/aim';

import type { Db } from './types';

/** Where cards were first shown in the camera view, so they are there again next time. */
export function getSpots(db: Db, memoryIDs: readonly string[]): Map<string, Direction> {
  const rows = db.all<Direction & { memoryID: string }>(
    `SELECT * FROM cardSpot WHERE memoryID IN (${memoryIDs.map(() => '?').join(', ')})`,
    [...memoryIDs],
  );
  return new Map(rows.map(({ memoryID, heading, tilt }) => [memoryID, { heading, tilt }]));
}

/** Cards that already have a spot keep it. */
export function keepSpots(db: Db, spots: ReadonlyMap<string, Direction>): void {
  db.transaction(() => {
    for (const [id, { heading, tilt }] of spots) {
      db.run('INSERT OR IGNORE INTO cardSpot (memoryID, heading, tilt) VALUES (?, ?, ?)', [id, heading, tilt]);
    }
  });
}
