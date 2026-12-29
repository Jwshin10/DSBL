import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { enterForeground, gate, leaveForeground, tidyUp } from '@/services/app';
import { coverInAppSwitcher } from '@/services/native/appSwitcher';
import { registerBackgroundScan } from '@/services/tasks';

import { mapFocus } from './map/focus';

/** What happens when the app starts, comes back, leaves, or is opened from a notification. */
export function useLifecycle() {
  const router = useRouter();

  useEffect(() => {
    void coverInAppSwitcher();
    tidyUp();
    void registerBackgroundScan();
    if (AppState.currentState !== 'background') void enterForeground();
    // 'inactive' covers permission prompts and Control Centre, which shouldn't lock anything.
    const states = AppState.addEventListener('change', (state) => {
      if (state === 'active') void enterForeground();
      if (state === 'background') leaveForeground();
    });
    const clock = setInterval(gate.tick, 3000);
    return () => {
      states.remove();
      clearInterval(clock);
    };
  }, []);

  useEffect(() => {
    // Only shows the place on the map. Opening it still takes a precise location.
    const open = (response: Notifications.NotificationResponse | null) => {
      const placeID = response?.notification.request.content.data?.placeID;
      if (typeof placeID !== 'string') return;
      if (router.canDismiss()) router.dismissAll();
      mapFocus.show(placeID);
      Notifications.clearLastNotificationResponse();
    };
    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [router]);
}
