import { distance } from '@/core/geo';
import {
  regionTransition, selectGeofences, USER_CIRCLE, type Presence, type RegionEvent,
} from '@/core/geofences';
import { whyNotNotify } from '@/core/notify';
import { time, tuning } from '@/core/tuning';
import type { Coordinate } from '@/core/types';
import { ignoredAreas } from '@/db/areas';
import { lastSavedAt, lastSaves } from '@/db/memories';
import { allPlaces, getPlace, setPlaceTime } from '@/db/places';
import { getSetting, setSetting } from '@/db/settings';
import type { Db } from '@/db/types';

import type { Clock, Notifier, RegionMonitor } from './ports';

/** Reports this soon after we start monitoring describe where the user already is. */
const SETTLING = 10_000;

export type Arrivals = ReturnType<typeof createArrivals>;

/** Arrival alerts. Must work with no screen open. See SPEC.md section 10. */
export function createArrivals(deps: {
  db: Db;
  clock: Clock;
  monitor: RegionMonitor;
  notifier: Notifier;
  position: () => Promise<Coordinate | null>;
}) {
  const { db, clock, monitor, notifier } = deps;

  /** Chooses which areas to monitor again. Call when places change and when the app opens. */
  async function refresh(): Promise<void> {
    if (!monitor.supported) return;
    if (!getSetting(db, 'arrivalAlerts') || !(await monitor.hasPermission())) {
      setSetting(db, 'geofences', { registeredAt: 0, presence: {} });
      await monitor.stop();
      return;
    }
    const user = await deps.position();
    const places = allPlaces(db);
    const regions = selectGeofences(places, user);
    const before = getSetting(db, 'geofences').presence;
    const now = clock.now();

    // Places saved from afar were never "left", so start their away clock from here.
    const saves = lastSaves(db);
    db.transaction(() => {
      for (const place of places) {
        const isAway = user
          ? distance(place, user) > tuning.arrivalRadius
          : before[place.id] === 'outside';
        if (isAway && (place.lastExitAt === null || place.lastExitAt < (saves.get(place.id) ?? 0))) {
          setPlaceTime(db, place.id, 'lastExitAt', now);
        }
      }
    });

    const presence: Record<string, Presence> = {};
    for (const { identifier } of regions) {
      presence[identifier] = identifier === USER_CIRCLE ? 'inside' : (before[identifier] ?? 'unknown');
    }
    // Saved first: iOS reports the state of each area as soon as monitoring starts.
    setSetting(db, 'geofences', { registeredAt: now, presence });
    if (regions.length > 0) await monitor.start(regions);
    else await monitor.stop();
  }

  async function handle(
    identifier: string,
    event: RegionEvent,
    appInForeground: boolean,
  ): Promise<void> {
    if (!getSetting(db, 'arrivalAlerts')) return;
    const fences = getSetting(db, 'geofences');
    const before = fences.presence[identifier];
    // A leftover from an earlier list.
    if (before === undefined) return;
    const now = clock.now();
    const step = regionTransition(before, event, now - fences.registeredAt < SETTLING);
    setSetting(db, 'geofences', {
      ...fences,
      presence: { ...fences.presence, [identifier]: step.presence },
    });

    if (identifier === USER_CIRCLE) {
      if (step.left) await refresh();
      return;
    }
    const place = getPlace(db, identifier);
    if (!place) return;
    if (step.left) setPlaceTime(db, place.id, 'lastExitAt', now);
    if (!step.arrived || appInForeground) return;

    const sentAt = getSetting(db, 'arrivalsSentAt');
    const refusal = whyNotNotify({
      place,
      lastSavedAt: lastSavedAt(db, place.id),
      sentAt,
      ignoredAreas: ignoredAreas(db),
      now,
      timeZone: clock.timeZone(),
    });
    if (refusal) return;
    // Recorded before sending, so arriving at two places at once can't pass the daily limit.
    setPlaceTime(db, place.id, 'lastNotifiedAt', now);
    setSetting(db, 'arrivalsSentAt', [...sentAt.filter((at) => now - at < 3 * time.DAY), now]);
    await notifier.arrival({ id: place.id, name: place.name });
  }

  return { refresh, handle };
}
