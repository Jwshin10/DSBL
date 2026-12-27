import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { tuning } from '@/core/tuning';

import { createPreviews } from '../previews';
import { videoFrame } from './media';
import { photoLibrary } from './photos';
import { makeID } from './system';

const folder = () => new Directory(Paths.cache, 'previews');

async function shrink(source: Parameters<typeof ImageManipulator.manipulate>[0]): Promise<string> {
  const side = tuning.previewMaxSide;
  const image = await ImageManipulator.manipulate(source, { maxWidth: side, maxHeight: side }).renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  image.release();
  if (!folder().exists) folder().create({ intermediates: true, idempotent: true });
  const file = new File(folder(), `${makeID()}.jpg`);
  await new File(result.uri).move(file);
  return file.uri;
}

/**
 * Library items are read here rather than given to `expo-image` as ph:// addresses, which it
 * showed as empty squares on a real iPhone.
 */
export const previews = createPreviews(async (uri, kind) => {
  if (!uri.startsWith('ph://')) {
    return kind === 'photo' ? uri : shrink(await videoFrame(uri, tuning.previewMaxSide));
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

/** Once per launch: iOS may have removed some, and nothing remembers the rest. */
export function clearPreviews() {
  if (folder().exists) folder().delete();
}
