import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';

import { arrivalsBlocked, type ArrivalBlock } from '@/core/notify';
import { useAppActive, useData, useLocationState } from '@/features/hooks';
import { settings } from '@/services/app';
import { location } from '@/services/native/location';
import { inExpoGo } from '@/services/native/system';

/** What stops arrival alerts, checked again on each return to the app. Null while unknown. */
export function useArrivalsBlocked(): ArrivalBlock[] | null {
  const active = useAppActive();
  const alertsOn = useData(() => settings.get('arrivalAlerts'));
  const { background, precise } = useLocationState();
  const [notifications, setNotifications] = useState<boolean | null>(null);

  useEffect(() => {
    if (!active || inExpoGo) return;
    let current = true;
    // Location first too: until it has been read, "Always" looks off.
    void Promise.all([Notifications.getPermissionsAsync(), location.refresh()]).then(([p]) => {
      if (current) setNotifications(p.granted);
    });
    return () => {
      current = false;
    };
  }, [active, alertsOn]);

  const blocked =
    notifications === null
      ? null
      : arrivalsBlocked({ alertsOn, notifications, always: background, precise });
  const works = notifications !== null && alertsOn && blocked === null;
  useEffect(() => {
    if (works && settings.get('arrivalPauseDismissed')) settings.set('arrivalPauseDismissed', false);
  }, [works]);
  return blocked;
}
