import { Appearance } from 'react-native';

import type { AppearanceMode } from '@/db/settings';

/** Applies to the whole app, with its keyboards and alerts, and to nothing else on the phone. */
export const applyAppearance = (mode: AppearanceMode) => Appearance.setColorScheme(mode);
