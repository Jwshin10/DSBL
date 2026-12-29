import { Directory, File, Paths } from 'expo-file-system';

import { tuning } from '@/core/tuning';

import { createPreviews } from '../previews';
import { videoFrame } from './media';
import { photoLibrary } from './photos';
import { writeJpeg, type PictureSource } from './pictures';
import { makeID } from './system';

const folder = () => new Directory(Paths.cache, 'previews');

async function shrink(source: PictureSource): Promise<string> {
  if (!folder().exists) folder().create({ intermediates: true, idempotent: true });
  const file = new File(folder(), `${makeID()}.jpg`);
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
  try {
    // PhotoKit makes the small version itself, for videos too, without fetching the original.
    return await shrink(uri);
  } catch (error) {
    // The way saving reads a photo. Not for videos: it could download hundreds of megabytes.
    if (kind === 'video') throw error;
    return shrink(await photoLibrary.file(uri));
  }
});

/** Once per launch, as iOS may have removed some, and when everything is deleted. */
export function clearPreviews() {
  previews.clear();
  if (folder().exists) folder().delete();
}
