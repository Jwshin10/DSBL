import { Directory, File, Paths } from 'expo-file-system';

import { isPreviewFresh, keptPreviewName } from '@/core/previews';
import { tuning } from '@/core/tuning';

import { createPreviews } from '../previews';
import { videoFrame } from './media';
import { photoLibrary } from './photos';
import { writeJpeg, type PictureSource } from './pictures';
import { makeID } from './system';

const folder = () => new Directory(Paths.cache, 'previews');

/** One that doesn't exist was never modified, so it isn't. */
const fresh = (file: File) => isPreviewFresh(file.name, file.lastModified, Date.now());

/** `writeJpeg` moves a finished file into place, so a half-written one is never found here. */
async function shrink(source: PictureSource, name = `${makeID()}.jpg`): Promise<string> {
  if (!folder().exists) folder().create({ intermediates: true, idempotent: true });
  const file = new File(folder(), name);
  if (file.exists) file.delete();
  await writeJpeg(source, file, tuning.previewMaxSide, 0.8);
  return file.uri;
}

async function shrinkVideo(uri: string): Promise<string> {
  const frame = await videoFrame(uri, tuning.previewMaxSide);
  try {
    return await shrink(frame);
  } finally {
    frame.release();
  }
}

/** Library items are read the way saving reads them, so what shows here can also be saved. */
export const previews = createPreviews(async (uri, kind) => {
  if (!uri.startsWith('ph://')) {
    return kind === 'photo' ? uri : shrinkVideo(uri);
  }
  const name = keptPreviewName(uri);
  const kept = new File(folder(), name);
  if (fresh(kept)) return kept.uri;
  try {
    // PhotoKit makes the small version itself, for videos too, without fetching the original.
    return await shrink(uri, name);
  } catch (error) {
    // The way saving reads a photo. Not for videos: it could download hundreds of megabytes.
    if (kind === 'video') throw error;
    return shrink(await photoLibrary.file(uri), name);
  }
}, {
  // Only ever a copy made here: a file from the camera or picker is its own preview.
  discard(uri) {
    if (!uri.startsWith('ph://')) return;
    const kept = new File(folder(), keptPreviewName(uri));
    if (kept.exists) kept.delete();
  },
});

/** Once per launch: keeps the library's recent pictures and removes the rest. */
export function tidyPreviews() {
  if (!folder().exists) return;
  for (const item of folder().list()) {
    if (!(item instanceof File && fresh(item))) item.delete();
  }
}

/** When everything is deleted. */
export function clearPreviews() {
  previews.clear();
  if (folder().exists) folder().delete();
}
