import * as BackgroundTask from 'expo-background-task';
import { GeofencingEventType, type LocationRegion } from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { arrivals, fillNames, isOnScreen, scanner } from './app';
import { GEOFENCE_TASK } from './native/arrivals';
import { inExpoGo } from './native/system';

/**
 * Background work. iOS may start the app just to run one of these, with no screen open, so they
 * are defined here at the top level and `index.ts` loads this file before anything else.
 */
const SCAN_TASK = 'dsbl-photo-scan';

if (!inExpoGo) {
  TaskManager.defineTask<{ eventType: GeofencingEventType; region: LocationRegion }>(
    GEOFENCE_TASK,
    async ({ data, error, executionInfo }) => {
      if (error || !data?.region?.identifier) return;
      const onScreen = executionInfo.appState
        ? executionInfo.appState !== 'background'
        : isOnScreen();
      await arrivals.handle(
        data.region.identifier,
        data.eventType === GeofencingEventType.Enter ? 'enter' : 'exit',
        onScreen,
      );
    },
  );

  TaskManager.defineTask(SCAN_TASK, async () => {
    try {
      await scanner.run();
      await fillNames();
      // Waited for: iOS may suspend the app once this returns. A failure only delays alerts.
      await arrivals.refresh().catch(() => undefined);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

Notifications.setNotificationHandler({
  // The app is already open: the map shows the place.
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** iOS decides if and when this runs, so nothing in the app may depend on it. */
export async function registerBackgroundScan() {
  if (inExpoGo) return;
  try {
    await BackgroundTask.registerTaskAsync(SCAN_TASK, { minimumInterval: 12 * 60 });
  } catch {
    // Background refresh is off. Scans still run when the app opens.
  }
}
