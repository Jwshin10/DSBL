import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import { Linking } from 'react-native';

import type { Coordinate } from '@/core/types';
import type { Operator } from '@/legal';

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

/** Opens Apple Maps with a route there. Only the coordinate is sent. */
export const openDirections = ({ latitude, longitude }: Coordinate) =>
  void Linking.openURL(`http://maps.apple.com/?daddr=${latitude.toFixed(6)},${longitude.toFixed(6)}`);

export const openPhoneSettings = () => void Linking.openSettings();

/** Who runs Linger, from `app.config.ts`. Null until it is filled in there. */
export const operator: Operator | null = Constants.expoConfig?.extra?.operator ?? null;

/** Starts an email. Without a mail app nothing opens, but the address can be read in the terms. */
export const writeTo = (email: string) => void Linking.openURL(`mailto:${email}`).catch(() => undefined);
