import { useEffect, useRef, useState } from 'react';

import { cameraDirection, type Matrix } from '@/core/aim';
import { tuning } from '@/core/tuning';
import { watchAim } from '@/services/native/aim';

export type CardFrame = {
  /** Whether saved directions are used. Otherwise cards fill an arc. */
  reliable: boolean;
  declination: number;
  /** Where the user first faced, from true north if `reliable`. */
  facing: number;
};

/**
 * What cards are laid out against. Chosen once, and again only if a poor compass gets better:
 * the gyroscope holds the view steady if it gets worse. Looking at a memory doesn't start over.
 */
export function useCardFrame(paused: boolean, onMatrix: (matrix: Matrix) => void): CardFrame | null {
  const [frame, setFrame] = useState<CardFrame | null>(null);
  const settled = useRef<'arc' | 'compass' | null>(null);

  useEffect(() => {
    if (paused) return;
    const startedAt = Date.now();
    return watchAim(({ matrix, declination, reliable }) => {
      onMatrix(matrix);
      if (settled.current === 'compass') return;
      if (!reliable && (settled.current === 'arc' || Date.now() - startedAt < tuning.compassWait)) return;
      settled.current = reliable ? 'compass' : 'arc';
      const correction = reliable ? (declination ?? 0) : 0;
      setFrame({ reliable, declination: correction, facing: cameraDirection(matrix, correction).heading });
    });
  }, [onMatrix, paused]);

  return frame;
}
