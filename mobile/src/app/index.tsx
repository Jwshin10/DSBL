import { Redirect } from 'expo-router';

import { useData } from '@/features/hooks';
import { MapScreen } from '@/features/map/MapScreen';
import { settings } from '@/services/app';

export default function Home() {
  const onboarded = useData(() => settings.get('onboarded'));
  const tutorialDue = useData(() => settings.get('tutorialDue'));
  if (!onboarded) return <Redirect href="/onboarding" />;
  return tutorialDue ? <Redirect href="/tutorial" /> : <MapScreen />;
}
