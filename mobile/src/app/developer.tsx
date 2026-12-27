import { Redirect } from 'expo-router';

import { DeveloperScreen } from '@/features/settings/DeveloperScreen';
import { developerTools } from '@/services/native/system';

/** Doesn't exist in released versions. */
export default function Developer() {
  return developerTools ? <DeveloperScreen /> : <Redirect href="/" />;
}
