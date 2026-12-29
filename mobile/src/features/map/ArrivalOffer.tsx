import { useState } from 'react';
import { Alert } from 'react-native';

import type { ArrivalBlock } from '@/core/notify';
import { refreshArrivals, settings } from '@/services/app';
import { requestNotifications } from '@/services/native/arrivals';
import { location } from '@/services/native/location';
import { openPhoneSettings } from '@/services/native/system';
import { strings } from '@/strings';
import { Button, Card, T } from '@/ui';

/** Asks for notifications, then Always location. Returns whether alerts are now on. */
export async function turnOnArrivals(): Promise<boolean> {
  settings.set('arrivalOffered', true);
  const refused = (message: string) =>
    Alert.alert(strings.arrival.offerTitle, message, [
      { text: strings.common.close, style: 'cancel' },
      { text: strings.common.openSettings, onPress: openPhoneSettings },
    ]);
  if (!(await requestNotifications())) {
    refused(strings.arrival.needsNotifications);
    return false;
  }
  if (!(await location.requestAlways())) {
    refused(strings.arrival.needsAlways);
    return false;
  }
  settings.set('arrivalAlerts', true);
  refreshArrivals();
  return true;
}

/** While alerts are on but iPhone Settings stops them. */
export function ArrivalsPaused({ off }: { off: readonly ArrivalBlock[] }) {
  return (
    <Card>
      <T variant="heading">{strings.settings.arrivals}</T>
      <T dim>{strings.arrival.paused(off)}</T>
      <Button kind="primary" icon="bell" label={strings.common.openSettings} onPress={openPhoneSettings} />
      <Button
        kind="plain"
        label={strings.common.close}
        onPress={() => settings.set('arrivalPauseDismissed', true)}
      />
    </Card>
  );
}

/** Shown once, after the first memory is saved. */
export function ArrivalOffer() {
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <T variant="heading">{strings.arrival.offerTitle}</T>
      <T dim>{strings.arrival.offerBody}</T>
      <Button
        kind="primary"
        icon="bell"
        label={strings.arrival.offerYes}
        busy={busy}
        onPress={() => {
          setBusy(true);
          void turnOnArrivals().finally(() => setBusy(false));
        }}
      />
      <Button
        kind="plain"
        label={strings.arrival.offerNo}
        onPress={() => settings.set('arrivalOffered', true)}
      />
    </Card>
  );
}
