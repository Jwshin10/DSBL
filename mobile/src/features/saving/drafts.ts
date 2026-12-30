import { plausibleDate } from '@/core/dates';
import { assetCoordinate } from '@/core/moments';
import type { Coordinate, FoundAsset, LocationSource, MemoryKind } from '@/core/types';
import { clock, gate, geocoder, photos, placesChanged, save, settings, suggestions } from '@/services/app';
import { orCancelled } from '@/services/ports';

/** Something the user chose to keep, before it has everything a memory needs. */
export type Draft = {
  key: string;
  kind: MemoryKind;
  /** The photo's ID in the library, if it has one. */
  assetID: string | null;
  /** A file made by the camera or the system picker. Library items get theirs when saving. */
  fileUri: string | null;
  capturedAt: number | null;
  at: Coordinate | null;
  accuracy: number | null;
  locationSource: LocationSource;
  heading: number | null;
  note: string | null;
  durationMs: number | null;
  pixelWidth: number | null;
  pixelHeight: number | null;
  /** Taken in the app, so it should also go to Photos. */
  isCapture: boolean;
  /** What the user chose to call the place, if they did. */
  placeName?: string;
  /** What was drawn on it, as `core/doodle.ts` writes it. */
  doodle?: string | null;
};

export function draftFromAsset(asset: FoundAsset, note: string, doodle: string | null = null): Draft {
  return {
    key: asset.assetID,
    kind: asset.kind,
    assetID: asset.assetID,
    fileUri: null,
    capturedAt: asset.capturedAt,
    at: assetCoordinate(asset),
    accuracy: null,
    locationSource: 'photoMetadata',
    heading: null,
    note: note.trim() || null,
    doodle,
    durationMs: asset.durationMs,
    pixelWidth: asset.pixelWidth,
    pixelHeight: asset.pixelHeight,
    isCapture: false,
  };
}

export const previewUri = (draft: Draft) => draft.fileUri ?? draft.assetID;
export const needsPlace = (draft: Draft) => draft.at === null;
export const needsDate = (draft: Draft) => !plausibleDate(draft.capturedAt, clock.now());

/**
 * What each capture became in Photos, by its file. Drafts are copied on the way here, so noting it on
 * one would be forgotten, and trying again would add another copy.
 */
const inPhotos = new Map<string, string>();

/** Saves one draft that has a place and a date. */
export async function saveDraft(draft: Draft, signal: AbortSignal) {
  if (!draft.at || draft.capturedAt === null) throw new Error('Draft is incomplete');
  // Saving needs the name of the place. Asked for now, it's there once the media is ready.
  void geocoder.describe(draft.at);
  let { heading } = draft;
  let uri = draft.fileUri;
  if (draft.kind !== 'note' && !uri) {
    // May download from iCloud, so it can be cancelled.
    uri = await orCancelled(photos.file(draft.assetID!), signal);
    if (draft.kind === 'photo') heading = await orCancelled(photos.heading(draft.assetID!), signal);
  }
  let assetID = draft.assetID ?? (uri && inPhotos.get(uri)) ?? null;
  if (draft.isCapture && uri && !assetID && settings.get('saveCapturesToPhotos')) {
    try {
      assetID = await photos.add(uri);
      if (assetID) {
        inPhotos.set(uri, assetID);
        suggestions.markSaved(assetID, draft.kind === 'video' ? 'video' : 'photo');
      }
    } catch {
      // The memory matters more than the extra copy.
    }
  }
  const saved = await save(
    {
      kind: draft.kind,
      capturedAt: draft.capturedAt,
      at: draft.at,
      horizontalAccuracy: draft.accuracy,
      locationSource: draft.locationSource,
      heading,
      note: draft.note,
      doodle: draft.doodle,
      media:
        draft.kind === 'note' || !uri
          ? undefined
          : { kind: draft.kind, uri, temporary: draft.fileUri !== null },
      sourceAssetID: assetID,
    },
    signal,
  );
  if (uri) inPhotos.delete(uri);
  // Only now, so that giving up before saving renames nothing.
  if (draft.placeName) {
    gate.renamePlace(saved.placeID, draft.placeName);
    placesChanged();
  }
  return saved;
}
