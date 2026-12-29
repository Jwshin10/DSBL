export type Coordinate = { latitude: number; longitude: number };

export type Fix = Coordinate & {
  /** Radius of uncertainty in metres. */
  accuracy: number;
  /** UTC milliseconds. */
  timestamp: number;
};

export type MemoryKind = 'photo' | 'video' | 'note';
export type LocationSource = 'photoMetadata' | 'currentLocation' | 'userPicked';
export type Decision = 'pending' | 'saved' | 'skipped';

/** The symbols a place can be sealed with. The user's own choice, not memory content. */
export const SEALS = ['heart', 'star', 'cat', 'leaf', 'cup', 'music', 'house', 'sun'] as const;
export type Seal = (typeof SEALS)[number];

export type Place = Coordinate & {
  id: string;
  name: string | null;
  createdAt: number;
  firstReturnAt: number | null;
  lastOpenedAt: number | null;
  lastNotifiedAt: number | null;
  lastExitAt: number | null;
  seal: Seal | null;
};

/**
 * Everything a screen may know about a locked place. Content must never be added here:
 * see SPEC.md section 6. A test checks the keys.
 */
export type LockedPlace = {
  id: string;
  name: string | null;
  coordinate: Coordinate;
  memoryCount: number;
  seal: Seal | null;
};

export type IgnoredArea = Coordinate & { id: string; name: string | null; radius: number };

/** A library photo or video the scan found. */
export type FoundAsset = {
  assetID: string;
  kind: 'photo' | 'video';
  capturedAt: number | null;
  latitude: number | null;
  longitude: number | null;
  durationMs: number | null;
  pixelWidth: number | null;
  pixelHeight: number | null;
};
