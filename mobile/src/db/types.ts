export type SqlValue = string | number | null;

export type Table =
  | 'place' | 'memory' | 'assetDecision' | 'ignoredArea' | 'setting' | 'friendPlace' | 'share' | 'cardSpot';

/**
 * The little of SQLite the app uses. Synchronous on purpose: transactions can't interleave with
 * other work, and the lock can be read during a render.
 */
export interface Db {
  exec(sql: string): void;
  run(sql: string, params?: SqlValue[]): number;
  all<T>(sql: string, params?: SqlValue[]): T[];
  first<T>(sql: string, params?: SqlValue[]): T | null;
  /** Runs `work` in a transaction, undoing everything if it throws. */
  transaction<T>(work: () => T): T;
  /** Grows with every write to these tables, so what was read before it can be reused until then. */
  writes(tables: readonly Table[]): number;
}
