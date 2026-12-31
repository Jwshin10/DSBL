/** Starting values from SPEC.md section 4. Adjust here after walking around with the app. */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const tuning = {
  /** How soon sharing, backup and a friend's place that failed are tried again (ms). */
  retryEvery: 30_000,
  /** The wait doubles while it keeps failing, up to this (ms). */
  retryAtMost: 4 * MINUTE,
  /** How long the sign-in screen waits for an emailed code (ms). Supabase's default life of a code. */
  signInCodeLife: HOUR,
  /** Characters in a note. The server accepts no more. */
  noteMaxLength: 20_000,
  /** Cells along the longer side of a picture that can be drawn on. */
  doodleGrid: 128,
  /** Characters in a drawing's text (`core/doodle.ts`). The server accepts up to 20 000. */
  doodleMaxLength: 16_000,
  /** Characters in one piece of text typed on a picture. */
  captionMaxLength: 200,
  /** How far a sticker or text can be pinched smaller or larger (percent). */
  itemMinSize: 50,
  itemMaxSize: 400,
  /** How far VoiceOver moves a sticker or text at a time, as a share of the picture's longer side. */
  editorStep: 0.05,
  /** How long after saving a memory can be edited from the screen that says it was saved (ms). */
  editAfterSave: 10 * MINUTE,
  /**
   * A new memory this close to an existing place joins it (metres). No more than `unlockRadius`,
   * or a memory might not open where it was made.
   */
  placeMergeDistance: 7,
  /** How close you must be to open a place (metres). */
  unlockRadius: 10,
  /** How close you must be to see that something is there, still locked (metres). */
  viewRadius: 100,
  /** How far you must go before it locks again (metres). */
  relockDistance: 15,
  /** Fixes in a row beyond `relockDistance` needed to lock. */
  relockFixes: 3,
  /** How far you must have been for opening it to count as coming back (metres). */
  awayDistance: 110,
  /** GPS accuracy needed to unlock right away (metres). */
  goodAccuracy: 10,
  /** Accuracy accepted after `fallbackAfter` of trying (metres). */
  fallbackAccuracy: 25,
  fallbackAfter: 15_000,
  /** Accuracy good enough for anything but unlocking, such as saving a memory (metres). */
  usableAccuracy: 100,
  /** A location fix older than this can't unlock anything. */
  maxFixAge: 15_000,
  /** How long “I’m here now” waits for a good enough location (ms). */
  hereWait: 10_000,

  /** Background geofence size (metres). iOS doesn't notice smaller ones reliably. */
  arrivalRadius: 100,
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
  /** How long the small picture of a library item is kept from one launch to the next (ms). */
  previewKeptFor: 7 * DAY,
  /** How long a picture is held before it opens large (ms). Shorter than the usual half second. */
  holdToViewMs: 300,
  maxVideoSeconds: 180,
  /** How long the camera is left before the video light is asked for again (ms). */
  torchDelay: 300,
  /** How far the camera zooms in, in times, on a phone whose own range is `cameraZoomRange`. */
  cameraMaxZoom: 5,
  /**
   * The assumed range of an iPhone camera's own zoom, in times. The camera takes zoom as a fraction
   * of its range, which differs by model and can't be read. A smaller real range zooms less far.
   */
  cameraZoomRange: 100,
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
