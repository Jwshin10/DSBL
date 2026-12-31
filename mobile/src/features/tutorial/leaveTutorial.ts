import { useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';

import { settings } from '@/services/app';

/** Ends the tutorial, finished or skipped: back to Settings if it was opened there, else to the map. */
export function useLeaveTutorial(): () => void {
  const router = useRouter();
  // A second tap while the screen is closing would go back once more.
  const left = useRef(false);
  return useCallback(() => {
    if (left.current) return;
    left.current = true;
    settings.set('tutorialDue', false);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);
}
