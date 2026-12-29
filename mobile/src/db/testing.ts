import { DatabaseSync } from 'node:sqlite';

import { migrate } from './migrations';
import { countWrites } from './remember';
import type { Db, SqlValue } from './types';

/** An in-memory database with the same interface, for tests only. `file` puts it on disk. */
export function memoryDb(options: { migrated?: boolean; file?: string } = {}): Db & { close(): void } {
  const sqlite = new DatabaseSync(options.file ?? ':memory:');
  const db = countWrites({
    exec: (sql) => sqlite.exec(sql),
    run: (sql, params: SqlValue[] = []) => Number(sqlite.prepare(sql).run(...params).changes),
    all: <T>(sql: string, params: SqlValue[] = []) => sqlite.prepare(sql).all(...params) as T[],
    first: <T>(sql: string, params: SqlValue[] = []) =>
      (sqlite.prepare(sql).get(...params) as T | undefined) ?? null,
    transaction: <T>(work: () => T): T => {
      sqlite.exec('BEGIN');
      try {
        const result = work();
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  });
  if (options.migrated !== false) migrate(db);
  return { ...db, close: () => sqlite.close() };
}
