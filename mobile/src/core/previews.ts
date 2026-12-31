import { tuning } from './tuning';

const KEPT = 'ph-';

/** The file a library item's small picture is kept in, the same at every launch. */
export const keptPreviewName = (assetUri: string) =>
  `${KEPT}${assetUri.replace(/^ph:\/\//, '').replace(/[^a-z0-9]/gi, '')}.jpg`;

/**
 * Whether a small picture can still be used. Only library items' are kept, and not for long, so
 * that an edited photo catches up.
 */
export const isPreviewFresh = (name: string, madeAt: number | null, now: number) =>
  name.startsWith(KEPT) && madeAt !== null && now - madeAt < tuning.previewKeptFor;
