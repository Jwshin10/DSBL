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

export type ArrivalBlock = 'notifications' | 'always' | 'precise';

/** What in iPhone Settings stops arrival alerts that are switched on. Null when nothing does. */
export function arrivalsBlocked(phone: {
  alertsOn: boolean;
  notifications: boolean;
  always: boolean;
  precise: boolean;
}): ArrivalBlock[] | null {
  if (!phone.alertsOn) return null;
  const off: ArrivalBlock[] = [];
  if (!phone.notifications) off.push('notifications');
  // Without any background access, whether it would be precise doesn't come up yet.
  if (!phone.always) off.push('always');
  // iOS monitors no areas with an approximate location.
  else if (!phone.precise) off.push('precise');
  return off.length > 0 ? off : null;
}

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
