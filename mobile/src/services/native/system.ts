import { isRunningInExpoGo } from 'expo';
import { randomUUID } from 'expo-crypto';
import { Linking } from 'react-native';

import type { Clock, MakeID } from '../ports';

export const systemClock: Clock = {
  now: () => Date.now(),
  timeZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
};

export const makeID: MakeID = () => randomUUID();

/** Some features don't exist in Expo Go; screens say "needs a full build" there. */
export const inExpoGo = isRunningInExpoGo();

/** The developer screen. On while developing and in `development` cloud builds, never in released ones. */
export const developerTools = __DEV__ || process.env.EXPO_PUBLIC_DEVELOPER === '1';

export const openPhoneSettings = () => void Linking.openSettings();
