import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export type PictureSource = Parameters<typeof ImageManipulator.manipulate>[0];

/** Writes a JPEG no larger than `maxSide`, never enlarging. */
export async function writeJpeg(source: PictureSource, to: File, maxSide: number, quality: number) {
  // Large photos are shrunk while decoding, so the full size never has to fit in memory.
  const context = ImageManipulator.manipulate(source, { maxWidth: maxSide, maxHeight: maxSide });
  try {
    const image = await context.renderAsync();
    try {
      const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
      await new File(result.uri).move(to);
    } finally {
      image.release();
    }
  } finally {
    // It holds on to the picture as well. Otherwise many would pile up while saving a batch.
    context.release();
  }
}
