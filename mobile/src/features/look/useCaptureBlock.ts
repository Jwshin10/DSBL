import { useEffect } from 'react';

import { blockCapture } from '@/services/native/appSwitcher';

/** While `on`, which is while something from a friend is drawn, screenshots come out blank. */
export function useCaptureBlock(on: boolean) {
  useEffect(() => (on ? blockCapture() : undefined), [on]);
}
