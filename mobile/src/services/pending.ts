import { inIgnoredArea, tooOld } from '@/core/scan';
import type { FoundAsset } from '@/core/types';
import { ignoredAreas } from '@/db/areas';
import { pendingAssets } from '@/db/decisions';
import { remember } from '@/db/remember';
import { getSetting } from '@/db/settings';
import type { Db } from '@/db/types';

/**
 * Photos waiting for an answer. Ignored areas and the look-back date only hide them, so removing
 * an area or looking further back brings them back. The same list until something changes.
 */
export function createPending(db: Db): () => readonly FoundAsset[] {
  const elsewhere = remember(db, ['assetDecision', 'ignoredArea'], () => {
    const areas = ignoredAreas(db);
    return pendingAssets(db).filter((a) => !inIgnoredArea(a, areas));
  });
  let known: { from: readonly FoundAsset[]; notBefore: number; value: readonly FoundAsset[] } | null = null;
  return () => {
    const from = elsewhere();
    // Not remembered by table: settings are written all the time, and there can be thousands of photos.
    const notBefore = getSetting(db, 'lookBackFrom') ?? 0;
    if (known?.from !== from || known.notBefore !== notBefore) {
      known = { from, notBefore, value: from.filter((a) => !tooOld(a, notBefore)) };
    }
    return known.value;
  };
}
