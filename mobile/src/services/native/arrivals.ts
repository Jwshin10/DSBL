import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';

import { strings } from '@/strings';

import type { Notifier, RegionMonitor } from '../ports';
import { inExpoGo } from './system';

export const GEOFENCE_TASK = 'dsbl-arrivals';

export const regionMonitor: RegionMonitor = {
  supported: !inExpoGo,
  async hasPermission() {
    const { granted } = await Location.getBackgroundPermissionsAsync();
    return granted;
  },
  start: (regions) =>
    Location.startGeofencingAsync(
      GEOFENCE_TASK,
      regions.map((r) => ({ ...r, notifyOnEnter: true, notifyOnExit: true })),
    ),
  async stop() {
    if (inExpoGo) return;
    if (await Location.hasStartedGeofencingAsync(GEOFENCE_TASK)) {
      await Location.stopGeofencingAsync(GEOFENCE_TASK);
    }
  },
};

export const localNotifier: Notifier = {
  async arrival({ id, name }) {
    await Notifications.scheduleNotificationAsync({
      // Never the photo, date or note.
      content: {
        title: strings.arrival.title,
        body: name ?? undefined,
        sound: true,
        data: { placeID: id },
      },
      trigger: null,
    });
  },
  async cancelAll() {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.dismissAllNotificationsAsync();
  },
};

export async function requestNotifications(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}
