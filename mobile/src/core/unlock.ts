import { distance } from './geo';
import { tuning } from './tuning';
import type { Coordinate, Fix } from './types';

/**
 * The lock as a pure state machine. `openIDs` is ordered nearest first.
 * SPEC.md section 6 describes the rules.
 */
export type LockState = {
  openIDs: readonly string[];
  /** Fixes in a row beyond the relock distance, per open place. */
  farCounts: Readonly<Record<string, number>>;
  /** When the app started trying to get a good fix; null once it has one. */
  tryingSince: number | null;
};

export type LockStep = { state: LockState; opened: string[]; closed: string[] };

export function startTrying(now: number): LockState {
  return { openIDs: [], farCounts: {}, tryingSince: now };
}

export function fixCanUnlock(
  fix: Fix,
  now: number,
  precise: boolean,
  tryingSince: number | null,
): boolean {
  if (!precise) return false;
  if (now - fix.timestamp >= tuning.maxFixAge) return false;
  if (!(fix.accuracy >= 0)) return false;
  if (fix.accuracy <= tuning.goodAccuracy) return true;
  const triedFor = tryingSince === null ? 0 : now - tryingSince;
  return fix.accuracy <= tuning.fallbackAccuracy && triedFor >= tuning.fallbackAfter;
}

/**
 * Within unlocking distance of a place that can be seen but hasn't opened: the GPS is still settling,
 * so there is nowhere to walk to.
 */
export function atSpot(place: { near: boolean; distance: number | null }): boolean {
  return place.near && place.distance !== null && place.distance <= tuning.unlockRadius;
}

/** How brightly a place glows: full when it can open, dimmer the further away it is. */
export function brightness(metres: number): number {
  if (metres <= tuning.unlockRadius) return 1;
  const out = (metres - tuning.unlockRadius) / (tuning.viewRadius - tuning.unlockRadius);
  return 0.85 - 0.65 * Math.min(1, out);
}

export function stepLock(
  state: LockState,
  places: readonly (Coordinate & { id: string })[],
  fix: Fix,
  now: number,
  precise: boolean,
  /** False when re-checking a fix that was already counted, e.g. after a save. */
  isNewFix = true,
): LockStep {
  let tryingSince = state.tryingSince;
  if (fix.accuracy <= tuning.goodAccuracy) tryingSince = null;
  else if (tryingSince === null) tryingSince = now;

  const unlocks = fixCanUnlock(fix, now, precise, tryingSince);
  const wasOpen = new Set(state.openIDs);
  const open: { id: string; d: number }[] = [];
  const farCounts: Record<string, number> = {};
  const opened: string[] = [];

  for (const place of places) {
    const d = distance(place, fix);
    if (wasOpen.has(place.id)) {
      const before = state.farCounts[place.id] ?? 0;
      const far = d > tuning.relockDistance ? before + (isNewFix ? 1 : 0) : 0;
      if (far >= tuning.relockFixes) continue;
      if (far > 0) farCounts[place.id] = far;
      open.push({ id: place.id, d });
    } else if (unlocks && d <= tuning.unlockRadius) {
      open.push({ id: place.id, d });
      opened.push(place.id);
    }
  }

  open.sort((a, b) => a.d - b.d);
  const openIDs = open.map((p) => p.id);
  const stillOpen = new Set(openIDs);
  return {
    state: { openIDs, farCounts, tryingSince },
    opened,
    closed: state.openIDs.filter((id) => !stillOpen.has(id)),
  };
}
