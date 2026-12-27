/** Starting values from SPEC.md section 4. Adjust here after walking around with the app. */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const tuning = {
  /** Characters in a note. The server accepts no more. */
  noteMaxLength: 20_000,
  /** A new memory this close to an existing place joins it (metres). */
  placeMergeDistance: 40,
  /** How close you must be to open a place (metres). */
  unlockRadius: 75,
  /** How far you must go before it locks again (metres). */
  relockDistance: 110,
  /** Fixes in a row beyond `relockDistance` needed to lock. */
  relockFixes: 2,
  /** GPS accuracy needed to unlock right away (metres). */
  goodAccuracy: 50,
  /** Accuracy accepted after `fallbackAfter` of trying (metres). */
  fallbackAccuracy: 100,
  fallbackAfter: 15_000,
  /** A location fix older than this can't unlock anything. */
  maxFixAge: 15_000,

  /** Background geofence size (metres). */
  arrivalRadius: 150,
  /** iOS allows about 20 monitored areas per app. */
  maxGeofences: 20,
  minUserCircle: 200,
  maxUserCircle: 50_000,

  /** A longer gap between photos starts a new moment. */
  momentGap: 2 * HOUR,
  /** A bigger move between photos starts a new moment (metres). */
  momentDistance: 150,

  /** Minimum time between arrival notifications for one place. */
  placeNotifyCooldown: 30 * DAY,
  /** Most arrival notifications per day, all places. */
  dailyNotifyLimit: 2,
  /** How long the user must have been away before an arrival counts. */
  minimumAway: 12 * HOUR,

  /** How long after saving a location can be corrected from anywhere. */
  correctionWindow: DAY,
  /** Overlap between photo scans. */
  scanOverlap: DAY,
  ignoredAreaRadius: 150,
  /** Skips at one place before offering "Don't suggest from here". */
  skipsBeforeIgnoreOffer: 2,

  photoMaxSide: 2560,
  thumbnailMaxSide: 640,
  /** Longest side of the pictures in suggestions, in pixels. */
  previewMaxSide: 480,
  maxVideoSeconds: 180,
  /** Ask before a batch needing more than this (bytes). */
  bigBatchBytes: 500 * 1024 * 1024,

  /** Most cards shown at once when looking around. */
  cardsPerSet: 8,
  /** Most glows at the edge of the map, and how many of the nearest places they are chosen from. */
  mapHints: 3,
  mapHintCandidates: 12,
  /** How long to wait for a good compass before showing cards without it. */
  compassWait: 4000,
  /** Vertical field of view of the camera preview in portrait (degrees). */
  cameraFieldOfView: 65,
} as const;

export const time = { MINUTE, HOUR, DAY } as const;
