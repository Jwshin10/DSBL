import type { Db, Table } from './types';

const WRITES_TO = /^\s*(?:INSERT\s+(?:OR\s+\w+\s+)?INTO|UPDATE|DELETE\s+FROM)\s+(\w+)/i;

/** Counts writes to each table. Every write goes through the one `Db`, so none are missed. */
export function countWrites(db: Omit<Db, 'writes'>): Db {
  /** Writes that could be to any table. */
  let anywhere = 0;
  const counts = new Map<string, number>();
  return {
    ...db,
    exec(sql) {
      anywhere++;
      db.exec(sql);
    },
    run(sql, params) {
      const table = WRITES_TO.exec(sql)?.[1];
      if (table) counts.set(table, (counts.get(table) ?? 0) + 1);
      else anywhere++;
      return db.run(sql, params);
    },
    transaction(work) {
      try {
        return db.transaction(work);
      } catch (error) {
        // Undoing it changes everything it wrote back.
        anywhere++;
        throw error;
      }
    },
    writes: (tables) => tables.reduce((n, table) => n + (counts.get(table) ?? 0), anywhere),
  };
}

/**
 * Reads something once, and again only after one of the tables it comes from was written to.
 * Deleting a place deletes its memories, so for memories name both. Don't change the result.
 */
export function remember<T>(db: Db, tables: readonly Table[], read: () => T): () => T {
  let known: { at: number; value: T } | null = null;
  return () => {
    const at = db.writes(tables);
    if (known?.at !== at) known = { at, value: read() };
    return known.value;
  };
}
