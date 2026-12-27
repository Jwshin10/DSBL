import type { IgnoredArea } from '@/core/types';

import type { Db } from './types';

export function ignoredAreas(db: Db): IgnoredArea[] {
  return db.all<IgnoredArea>('SELECT * FROM ignoredArea ORDER BY name');
}

export function addIgnoredArea(db: Db, area: IgnoredArea): void {
  db.run('INSERT INTO ignoredArea (id, name, latitude, longitude, radius) VALUES (?, ?, ?, ?, ?)', [
    area.id,
    area.name,
    area.latitude,
    area.longitude,
    area.radius,
  ]);
}

export function removeIgnoredArea(db: Db, id: string): void {
  db.run('DELETE FROM ignoredArea WHERE id = ?', [id]);
}
