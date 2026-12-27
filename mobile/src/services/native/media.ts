import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { createVideoPlayer, type VideoPlayer } from 'expo-video';

import { tuning } from '@/core/tuning';

import { StorageFullError, type MediaFiles, type StoredMedia } from '../ports';
import { makeID } from './system';

/** Space kept free so the phone and the database keep working. */
const HEADROOM = 50 * 1024 * 1024;

const folder = () => new Directory(Paths.document, 'media');
const fileNamed = (name: string) => new File(folder(), name);

function ensureFolder() {
  const directory = folder();
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
}

function ensureSpace(bytes: number) {
  if (Paths.availableDiskSpace < bytes + HEADROOM) throw new StorageFullError();
}

type ImageSource = Parameters<typeof ImageManipulator.manipulate>[0];

/** Writes a JPEG no larger than `maxSide`, never enlarging. */
async function writeJpeg(source: ImageSource, to: string, maxSide: number, quality: number) {
  // Large photos are shrunk while decoding, so the full size never has to fit in memory.
  const image = await ImageManipulator.manipulate(source, {
    maxWidth: maxSide,
    maxHeight: maxSide,
  }).renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
  await new File(result.uri).move(fileNamed(to));
}

function whenReady(player: VideoPlayer): Promise<void> {
  if (player.status === 'readyToPlay') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(new Error('Video took too long to open')), 10_000);
    const subscription = player.addListener('statusChange', ({ status, error }) => {
      if (status === 'readyToPlay') done();
      if (status === 'error') done(new Error(error?.message ?? 'Video could not be opened'));
    });
    function done(error?: Error) {
      clearTimeout(timer);
      subscription.remove();
      if (error) reject(error);
      else resolve();
    }
  });
}

/** The first picture of a video file. */
export async function videoFrame(uri: string, maxSide: number) {
  const player = createVideoPlayer(uri);
  try {
    await whenReady(player);
    const [frame] = await player.generateThumbnailsAsync(0, { maxWidth: maxSide, maxHeight: maxSide });
    if (!frame) throw new Error('Video has no picture');
    return frame;
  } finally {
    player.release();
  }
}

async function writeVideoThumbnail(video: string, to: string): Promise<boolean> {
  try {
    const frame = await videoFrame(fileNamed(video).uri, tuning.thumbnailMaxSide);
    await writeJpeg(frame, to, tuning.thumbnailMaxSide, 0.8);
    return true;
  } catch {
    // A video without a thumbnail is still a memory.
    return false;
  }
}

function removeFiles(names: readonly string[]) {
  for (const name of names) {
    const file = fileNamed(name);
    if (file.exists) file.delete();
  }
}

export const mediaFiles: MediaFiles = {
  async store({ kind, uri, temporary }) {
    ensureFolder();
    const source = new File(uri);
    const id = makeID();
    const extension = kind === 'photo' ? '.jpg' : source.extension || '.mov';
    const stored = { mediaFilename: `${id}${extension}`, thumbnailFilename: `${id}-thumb.jpg` };
    try {
      let thumbnail: StoredMedia['thumbnailFilename'] = stored.thumbnailFilename;
      if (kind === 'photo') {
        ensureSpace(20 * 1024 * 1024);
        await writeJpeg(uri, stored.mediaFilename, tuning.photoMaxSide, 0.9);
        await writeJpeg(
          fileNamed(stored.mediaFilename).uri, stored.thumbnailFilename, tuning.thumbnailMaxSide, 0.8,
        );
      } else {
        ensureSpace(source.size);
        await source.copy(fileNamed(stored.mediaFilename));
        if (!(await writeVideoThumbnail(stored.mediaFilename, stored.thumbnailFilename))) {
          thumbnail = null;
        }
      }
      if (temporary && source.exists) source.delete();
      return { mediaFilename: stored.mediaFilename, thumbnailFilename: thumbnail };
    } catch (error) {
      removeFiles([stored.mediaFilename, stored.thumbnailFilename]);
      // The system's own message for a full disk isn't helpful, so check for that cause.
      if (Paths.availableDiskSpace < HEADROOM) throw new StorageFullError();
      throw error;
    }
  },

  async adopt(uri) {
    ensureFolder();
    const source = new File(uri);
    ensureSpace(source.size);
    const name = `${makeID()}${source.extension.toLowerCase()}`;
    await source.move(fileNamed(name));
    return name;
  },

  uri: (name) => fileNamed(name).uri,
  remove: removeFiles,
  list: () => (folder().exists ? folder().list().filter((f) => f instanceof File).map((f) => f.name) : []),
  totalBytes: () => (folder().exists ? (folder().size ?? 0) : 0),

  removeAll() {
    if (folder().exists) folder().delete();
    // Copies the camera and the system picker made on the way in.
    for (const item of Paths.cache.list()) {
      if (['Camera', 'ImagePicker', 'ImageManipulator', 'previews'].includes(item.name)) item.delete();
    }
  },
};
