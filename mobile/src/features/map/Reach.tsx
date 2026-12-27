import { useState } from 'react';
import { Circle } from 'react-native-maps';

import { distance } from '@/core/geo';
import { tuning } from '@/core/tuning';
import type { Fix } from '@/core/types';
import { useGate } from '@/features/hooks';
import { useTheme } from '@/ui';

/** Dotted circles around the user: memories open within the inner one and can be seen within the outer. */
export function Reach() {
  const { fix, status } = useGate();
  const theme = useTheme();
  const [centre, setCentre] = useState<Fix | null>(fix);
  // The map draws a moved circle from scratch, so small wobbles don't move it.
  if (fix && fix !== centre && (!centre || distance(centre, fix) > 1)) setCentre(fix);
  if (!fix || !centre || status === 'approximate' || !(fix.accuracy <= tuning.usableAccuracy)) return null;

  const color = theme.dark ? '255,214,92' : '176,98,20';
  const at = { latitude: centre.latitude, longitude: centre.longitude };
  return (
    <>
      <Circle
        center={at} radius={tuning.viewRadius}
        strokeColor={`rgba(${color},0.5)`} fillColor={`rgba(${color},0.05)`}
        strokeWidth={2.5} lineCap="round" lineDashPattern={DOTS}
      />
      <Circle
        center={at} radius={tuning.unlockRadius}
        strokeColor={`rgba(${color},0.75)`} fillColor={`rgba(${color},0.12)`}
        strokeWidth={3} lineCap="round" lineDashPattern={DOTS}
      />
    </>
  );
}

/** Round ends turn the shortest dash into a dot. */
const DOTS = [0.1, 7];
