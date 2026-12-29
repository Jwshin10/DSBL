import { validCoordinate } from './geo';
import type { Coordinate } from './types';

/**
 * Metadata arrives in two shapes: the system picker flattens GPS tags to `GPSLatitude`, while
 * `expo-media-library` nests them under `{GPS}` as `Latitude`. These helpers read both.
 */
export type Exif = Record<string, unknown>;

function section(exif: Exif, name: string): Exif {
  const value = exif[name];
  return value && typeof value === 'object' ? (value as Exif) : {};
}

function gps(exif: Exif, tag: string): unknown {
  return exif[`GPS${tag}`] ?? section(exif, '{GPS}')[tag];
}

function toNumber(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

export function exifCoordinate(exif: Exif | null | undefined): Coordinate | null {
  if (!exif) return null;
  const latitude = toNumber(gps(exif, 'Latitude'));
  const longitude = toNumber(gps(exif, 'Longitude'));
  if (latitude === null || longitude === null) return null;
  const south = gps(exif, 'LatitudeRef') === 'S';
  const west = gps(exif, 'LongitudeRef') === 'W';
  return validCoordinate(
    south ? -Math.abs(latitude) : latitude,
    west ? -Math.abs(longitude) : longitude,
  );
}

/** Direction the camera faced, only when it is measured from true north. */
export function exifHeading(exif: Exif | null | undefined): number | null {
  if (!exif || gps(exif, 'ImgDirectionRef') !== 'T') return null;
  const direction = toNumber(gps(exif, 'ImgDirection'));
  if (direction === null || direction < 0 || direction > 360) return null;
  return direction % 360;
}

/**
 * Capture time in UTC milliseconds, or null if there is none or it names no real date and time.
 * Without an offset the phone's own time zone is assumed.
 */
export function exifDate(exif: Exif | null | undefined): number | null {
  if (!exif) return null;
  const inner = section(exif, '{Exif}');
  const raw = exif.DateTimeOriginal ?? inner.DateTimeOriginal;
  if (typeof raw !== 'string') return null;
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(raw);
  if (!m) return null;
  const [year, month, day, hour, minute, second] = m.slice(1).map(Number) as [
    number, number, number, number, number, number,
  ];
  // `Date` would roll 30 February or 25:00 over into another day.
  const written = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    written.getUTCFullYear() !== year || written.getUTCMonth() !== month - 1 ||
    written.getUTCDate() !== day || hour > 23 || minute > 59 || second > 59
  ) {
    return null;
  }
  const offset = exif.OffsetTimeOriginal ?? inner.OffsetTimeOriginal;
  const o = typeof offset === 'string' ? /^([+-])(\d{2}):?(\d{2})$/.exec(offset.trim()) : null;
  if (o) {
    const minutes = (Number(o[2]) * 60 + Number(o[3])) * (o[1] === '-' ? -1 : 1);
    return written.getTime() - minutes * 60_000;
  }
  return new Date(year, month - 1, day, hour, minute, second).getTime();
}
