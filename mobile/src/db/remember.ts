import type { Db } from './types';

/** Counts writes. Every write goes through the one `Db`, so none are missed. */
export function countWrites(db: Omit<Db, 'writes'>): Db {
  let writes = 0;
  return {
    ...db,
    exec(sql) {
      writes++;
      db.exec(sql);
    },
    run(sql, params) {
      writes++;
      return db.run(sql, params);
    },
    transaction(work) {
      try {
        return db.transaction(work);
      } finally {
        // Undoing one is a change, too.
        writes++;
      }
    },
    writes: () => writes,
  };
}

/** Reads something once, and again only after the database was written to. Don't change the result. */
export function remember<T>(db: Db, read: () => T): () => T {
  let known: { at: number; value: T } | null = null;
  return () => {
    const at = db.writes();
    if (known?.at !== at) known = { at, value: read() };
    return known.value;
  };
}
