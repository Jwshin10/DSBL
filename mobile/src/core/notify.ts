import { dayKey } from './dates';
import { insideAny } from './geo';
import { tuning } from './tuning';
import type { Coordinate, IgnoredArea, Place } from './types';

export type NotifyInput = {
  place: Pick<Place, 'latitude' | 'longitude' | 'lastExitAt' | 'lastNotifiedAt'>;
  /** When the newest memory at this place was saved. */
  lastSavedAt: number;
  /** Times of recent arrival notifications, all places. */
  sentAt: readonly number[];
  ignoredAreas: readonly IgnoredArea[];
  now: number;
  timeZone: string;
};

export type NotifyRefusal =
  | 'never-left'
  | 'not-away-long-enough'
  | 'place-cooldown'
  | 'daily-limit'
  | 'ignored-area';

/** Null when an arrival notification may be sent, otherwise the first rule against it. */
export function whyNotNotify(input: NotifyInput): NotifyRefusal | null {
  const { place, now } = input;
  if (place.lastExitAt === null || place.lastExitAt < input.lastSavedAt) return 'never-left';
  if (now - place.lastExitAt < tuning.minimumAway) return 'not-away-long-enough';
  if (place.lastNotifiedAt !== null && now - place.lastNotifiedAt < tuning.placeNotifyCooldown) {
    return 'place-cooldown';
  }
  const today = dayKey(now, input.timeZone);
  const sentToday = input.sentAt.filter((at) => dayKey(at, input.timeZone) === today).length;
  if (sentToday >= tuning.dailyNotifyLimit) return 'daily-limit';
  if (insideAny(input.ignoredAreas, place as Coordinate)) return 'ignored-area';
  return null;
}
