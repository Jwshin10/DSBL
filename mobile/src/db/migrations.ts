import type { Db } from './types';

/**
 * Each entry upgrades the database by one version. Never edit one that has been merged: add a
 * new one at the end.
 */
export const migrations: readonly string[] = [
  // 1: first version
  `
  CREATE TABLE place (
    id TEXT PRIMARY KEY NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    name TEXT,
    createdAt INTEGER NOT NULL,
    firstReturnAt INTEGER,
    lastOpenedAt INTEGER,
    lastNotifiedAt INTEGER,
    lastExitAt INTEGER
  );
  CREATE TABLE memory (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('photo', 'video', 'note')),
    capturedAt INTEGER NOT NULL,
    timeZoneID TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    horizontalAccuracy REAL,
    locationSource TEXT NOT NULL
      CHECK (locationSource IN ('photoMetadata', 'currentLocation', 'userPicked')),
    heading REAL,
    note TEXT,
    mediaFilename TEXT,
    thumbnailFilename TEXT,
    sourceAssetID TEXT,
    savedAt INTEGER NOT NULL,
    placeID TEXT NOT NULL REFERENCES place(id) ON DELETE CASCADE
  );
  CREATE INDEX memory_place ON memory(placeID, capturedAt);
  CREATE INDEX memory_saved ON memory(savedAt);
  CREATE TABLE assetDecision (
    assetID TEXT PRIMARY KEY NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('pending', 'saved', 'skipped')),
    decidedAt INTEGER NOT NULL,
    capturedAt INTEGER,
    latitude REAL,
    longitude REAL,
    kind TEXT NOT NULL DEFAULT 'photo' CHECK (kind IN ('photo', 'video')),
    durationMs INTEGER,
    pixelWidth INTEGER,
    pixelHeight INTEGER
  );
  CREATE INDEX decision_state ON assetDecision(decision, capturedAt);
  CREATE TABLE ignoredArea (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    radius REAL NOT NULL DEFAULT 150
  );
  CREATE TABLE setting (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  // 2: friends and sharing, and four choices for the map instead of on or off
  `
  CREATE TABLE friendPlace (
    id TEXT PRIMARY KEY NOT NULL,
    ownerID TEXT NOT NULL,
    ownerName TEXT NOT NULL,
    placeID TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    name TEXT,
    memoryCount INTEGER NOT NULL,
    openedAt INTEGER
  );
  CREATE TABLE share (
    memoryID TEXT NOT NULL,
    accountID TEXT NOT NULL,
    people TEXT NOT NULL,
    sent TEXT,
    problem TEXT,
    PRIMARY KEY (memoryID, accountID)
  );
  INSERT INTO setting (key, value) SELECT 'mapFilter', '"none"' FROM setting WHERE key = 'showPins' AND value = 'false';
  DELETE FROM setting WHERE key = 'showPins';
  `,
  // 3: cards stay where they were in the camera view
  `
  CREATE TABLE cardSpot (
    memoryID TEXT PRIMARY KEY NOT NULL,
    heading REAL NOT NULL,
    tilt REAL NOT NULL
  );
  CREATE TRIGGER cardSpot_gone AFTER DELETE ON memory BEGIN
    DELETE FROM cardSpot WHERE memoryID = OLD.id;
  END;
  `,
  // 4: a symbol of the user's choosing on a place
  `ALTER TABLE place ADD COLUMN seal TEXT`,
  // 5: drawings on memories, as the text in core/doodle.ts
  `
  ALTER TABLE memory ADD COLUMN doodle TEXT;
  `,
];

export function migrate(db: Db, steps: readonly string[] = migrations): void {
  // Per connection, and must be outside a transaction.
  db.exec('PRAGMA foreign_keys = ON');
  const version = db.first<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  if (version > steps.length) {
    throw new Error(`Database version ${version} is newer than this app (${steps.length})`);
  }
  for (let next = version; next < steps.length; next++) {
    db.transaction(() => {
      db.exec(steps[next]!);
      db.exec(`PRAGMA user_version = ${next + 1}`);
    });
  }
}
