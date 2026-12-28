import { useEffect } from 'react';
import { Easing, useSharedValue, withTiming } from 'react-native-reanimated';

import { turnBetween } from '@/core/aim';
import { watchHeading } from '@/services/native/aim';

const TURN = { duration: 120, easing: Easing.linear };
const FADE = { duration: 250 };

/**
 * Which way the phone points, for the UI thread, while `on`. `turn` is in degrees and keeps
 * counting past 360, so turning through north never spins the long way round. `shown` is 0 while
 * the compass doesn't know.
 */
export function useHeading(on: boolean) {
  const turn = useSharedValue(0);
  const within = useSharedValue(20);
  const shown = useSharedValue(0);
  useEffect(() => {
    if (!on) return;
    let last: number | null = null;
    const stop = watchHeading((reading) => {
      shown.set(withTiming(reading ? 1 : 0, FADE));
      if (!reading) return;
      within.set(withTiming(reading.within, FADE));
      const next: number = last === null ? reading.heading : last + turnBetween(last, reading.heading);
      turn.set(last === null ? next : withTiming(next, TURN));
      last = next;
    });
    return () => {
      stop();
      shown.set(0);
    };
  }, [on, shown, turn, within]);
  return { turn, within, shown };
}
