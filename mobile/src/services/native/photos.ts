import * as MediaLibrary from 'expo-media-library';

import { exifHeading } from '@/core/exif';
import { validCoordinate } from '@/core/geo';

import type { LibraryAsset, PhotoAccess, PhotoLibrary } from '../ports';

const { Asset, AssetField, MediaType, Query } = MediaLibrary;

/** `expo-media-library` prefixes IDs with ph://, the system picker doesn't. Store one form. */
export function normalizeAssetID(id: string): string {
  return id.startsWith('ph://') ? id : `ph://${id}`;
}

function toAccess(p: MediaLibrary.PermissionResponse): PhotoAccess {
  if (p.accessPrivileges === 'limited') return 'limited';
  if (p.granted) return 'full';
  return p.status === 'undetermined' ? 'undetermined' : 'denied';
}

export const photoLibrary: PhotoLibrary = {
  access: async () => toAccess(await MediaLibrary.getPermissionsAsync(false)),
  requestAccess: async () => toAccess(await MediaLibrary.requestPermissionsAsync(false)),
  shareMore: () => MediaLibrary.presentPermissionsPicker(),

  // Hidden photos and all but the chosen photo of a burst are left out by PhotoKit's defaults,
  // which this query doesn't change. Shared albums need checking on a real phone: see TESTING.md.
  async page({ capturedSince, modifiedSince, offset, limit }) {
    let query = new Query()
      .within(AssetField.MEDIA_TYPE, [MediaType.IMAGE, MediaType.VIDEO])
      .orderBy({ key: AssetField.CREATION_TIME, ascending: false })
      .offset(offset)
      .limit(limit);
    if (capturedSince) query = query.gte(AssetField.CREATION_TIME, Math.floor(capturedSince));
    if (modifiedSince) query = query.gte(AssetField.MODIFICATION_TIME, Math.floor(modifiedSince));
    const rows = await query.exeForMetadata();
    return rows.map(
      (row): LibraryAsset => ({
        assetID: normalizeAssetID(row.id),
        mediaType: row.mediaType,
        mediaSubtypes: row.mediaSubtypes ?? [],
        capturedAt: row.creationTime,
        durationMs: row.duration,
        pixelWidth: row.width,
        pixelHeight: row.height,
      }),
    );
  },

  async location(assetID) {
    const at = await new Asset(assetID).getLocation();
    return at && validCoordinate(at.latitude, at.longitude);
  },

  capturedAt: (assetID) => new Asset(assetID).getCreationTime(),

  async exists(assetID) {
    try {
      await new Asset(assetID).getCreationTime();
      return true;
    } catch {
      return false;
    }
  },

  file: (assetID) => new Asset(assetID).getUri(),

  async heading(assetID) {
    try {
      return exifHeading(await new Asset(assetID).getExif());
    } catch {
      return null;
    }
  },

  async add(uri) {
    let permission = await MediaLibrary.getPermissionsAsync(true);
    if (!permission.granted && permission.canAskAgain) {
      permission = await MediaLibrary.requestPermissionsAsync(true);
    }
    if (!permission.granted) return null;
    const asset = await Asset.create(uri);
    return normalizeAssetID(asset.id);
  },

  onChange(listener) {
    const subscription = MediaLibrary.addListener(listener);
    return () => subscription.remove();
  },
};
