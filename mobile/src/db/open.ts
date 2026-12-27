import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import { migrate } from './migrations';
import type { Db } from './types';

function wrap(sqlite: SQLiteDatabase): Db {
  return {
    exec: (sql) => sqlite.execSync(sql),
    run: (sql, params = []) => sqlite.runSync(sql, params).changes,
    all: <T>(sql: string, params: (string | number | null)[] = []) =>
      sqlite.getAllSync<T>(sql, params),
    first: <T>(sql: string, params: (string | number | null)[] = []) =>
      sqlite.getFirstSync<T>(sql, params),
    transaction: <T>(work: () => T): T => {
      let result: T;
      sqlite.withTransactionSync(() => {
        result = work();
      });
      return result!;
    },
  };
}

export function openAppDatabase(): Db {
  const sqlite = openDatabaseSync('dsbl.db');
  sqlite.execSync('PRAGMA journal_mode = WAL');
  const db = wrap(sqlite);
  migrate(db);
  return db;
}
