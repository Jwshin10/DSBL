import { howLongAgo, partsToTime, plausibleDate, timeToParts } from '../dates';
import { exifCoordinate, exifDate, exifHeading } from '../exif';
import { estimateBytes, lookBackStart, modifiedSince, worthSuggesting } from '../scan';

const NOW = Date.UTC(2025, 5, 15);
const DAY = 86_400_000;

describe('EXIF', () => {
  test('reads flattened and nested GPS tags', () => {
    const at = { latitude: -33.86, longitude: 151.2 };
    expect(exifCoordinate({ GPSLatitude: 33.86, GPSLatitudeRef: 'S', GPSLongitude: 151.2, GPSLongitudeRef: 'E' })).toEqual(at);
    expect(exifCoordinate({ '{GPS}': { Latitude: 33.86, LatitudeRef: 'S', Longitude: 151.2, LongitudeRef: 'E' } })).toEqual(at);
    expect(exifCoordinate({})).toBeNull();
    expect(exifCoordinate({ GPSLatitude: 0, GPSLongitude: 0 })).toBeNull();
  });
  test('direction counts only from true north', () => {
    expect(exifHeading({ '{GPS}': { ImgDirection: 270.5, ImgDirectionRef: 'T' } })).toBe(270.5);
    expect(exifHeading({ GPSImgDirection: 360, GPSImgDirectionRef: 'T' })).toBe(0);
    expect(exifHeading({ GPSImgDirection: 270, GPSImgDirectionRef: 'M' })).toBeNull();
    expect(exifHeading({ GPSImgDirection: 270 })).toBeNull();
    expect(exifHeading(null)).toBeNull();
  });
  test('dates use the offset when there is one', () => {
    expect(exifDate({ DateTimeOriginal: '2024:05:01 12:30:00', OffsetTimeOriginal: '+02:00' })).toBe(Date.UTC(2024, 4, 1, 10, 30));
    expect(exifDate({ '{Exif}': { DateTimeOriginal: '2024:05:01 12:30:00', OffsetTimeOriginal: '-05:30' } })).toBe(Date.UTC(2024, 4, 1, 18));
    expect(exifDate({ DateTimeOriginal: '2024:05:01 12:30:00' })).toBe(new Date(2024, 4, 1, 12, 30).getTime());
    expect(exifDate({ DateTimeOriginal: '0000:00:00 00:00:00' })).toBeNull();
    expect(exifDate({})).toBeNull();
  });
  test('a date or time that doesn’t exist is no date, rather than another one', () => {
    for (const bad of [
      '2024:02:30 12:00:00', '2023:02:29 12:00:00', '2024:04:31 12:00:00',
      '2024:05:01 24:00:00', '2024:05:01 12:60:00', '2024:05:01 12:00:60', '0095:05:01 12:00:00',
    ]) {
      expect(exifDate({ DateTimeOriginal: bad })).toBeNull();
      expect(exifDate({ DateTimeOriginal: bad, OffsetTimeOriginal: '+09:00' })).toBeNull();
    }
    expect(exifDate({ DateTimeOriginal: '2024:02:29 23:59:59', OffsetTimeOriginal: '+00:00' }))
      .toBe(Date.UTC(2024, 1, 29, 23, 59, 59));
  });
});

describe('dates', () => {
  test('future and pre-1990 dates need asking', () => {
    expect(plausibleDate(NOW - DAY, NOW)).toBe(true);
    expect(plausibleDate(NOW + DAY, NOW)).toBe(false);
    expect(plausibleDate(Date.UTC(1989, 11, 31), NOW)).toBe(false);
    expect(plausibleDate(null, NOW)).toBe(false);
  });
  test('parts round-trip and impossible dates are refused', () => {
    const ms = new Date(2024, 1, 29, 8, 5).getTime();
    expect(partsToTime(timeToParts(ms))).toBe(ms);
    expect(partsToTime({ year: 2023, month: 2, day: 29, hour: 0, minute: 0 })).toBeNull();
    expect(partsToTime({ year: 2023, month: 1, day: 1, hour: 24, minute: 0 })).toBeNull();
  });
  test('how long ago', () => {
    const ago = (days: number) => howLongAgo(NOW - days * DAY, NOW);
    expect(ago(0.5).unit).toBe('today');
    expect(ago(3)).toEqual({ unit: 'day', count: 3 });
    expect(ago(15)).toEqual({ unit: 'week', count: 2 });
    expect(ago(95)).toEqual({ unit: 'month', count: 3 });
    expect(ago(365)).toEqual({ unit: 'year', count: 1 });
    expect(ago(365 * 4 + 1)).toEqual({ unit: 'year', count: 4 });
  });
  test('years ago turn over on the anniversary, with or without a leap day between', () => {
    const years = (then: Date, now: Date) => howLongAgo(then.getTime(), now.getTime()).count;
    // 730 days, then 1096.
    expect(years(new Date(2025, 5, 15, 18), new Date(2027, 5, 15, 19))).toBe(2);
    expect(years(new Date(2025, 5, 15, 18), new Date(2027, 5, 15, 9))).toBe(2);
    expect(years(new Date(2025, 5, 15, 18), new Date(2027, 5, 14, 19))).toBe(1);
    expect(years(new Date(2025, 5, 15, 18), new Date(2028, 5, 14, 19))).toBe(2);
    expect(years(new Date(2025, 5, 15, 18), new Date(2028, 5, 15, 9))).toBe(3);
    // Taken on a leap day.
    expect(years(new Date(2024, 1, 29, 12), new Date(2026, 1, 28, 12))).toBe(1);
    expect(years(new Date(2024, 1, 29, 12), new Date(2026, 2, 1, 12))).toBe(2);
  });
});

describe('scan rules', () => {
  const raw = { assetID: 'a', mediaType: 'image', mediaSubtypes: [] as string[], capturedAt: NOW };
  test('leaves out screenshots, screen recordings, audio and old photos', () => {
    expect(worthSuggesting(raw, 0)).toBe(true);
    expect(worthSuggesting({ ...raw, mediaSubtypes: ['livePhoto'] }, 0)).toBe(true);
    expect(worthSuggesting({ ...raw, mediaSubtypes: ['screenshot'] }, 0)).toBe(false);
    expect(worthSuggesting({ ...raw, mediaType: 'video', mediaSubtypes: ['screenRecording'] }, 0)).toBe(false);
    expect(worthSuggesting({ ...raw, mediaType: 'audio' }, 0)).toBe(false);
    expect(worthSuggesting(raw, NOW + 1)).toBe(false);
  });
  test('look-back choices', () => {
    expect(lookBackStart('new', NOW)).toBe(NOW);
    expect(lookBackStart('month', NOW)).toBe(NOW - 30 * DAY);
    expect(lookBackStart('everything', NOW)).toBe(0);
    expect(modifiedSince(NOW)).toBe(NOW - DAY);
  });
  test('ten minutes of 4K video is over the size limit, ten photos are not', () => {
    const video = { kind: 'video' as const, durationMs: 600_000, pixelWidth: 3840, pixelHeight: 2160 };
    const photo = { kind: 'photo' as const, durationMs: null, pixelWidth: 4032, pixelHeight: 3024 };
    expect(estimateBytes([video])).toBeGreaterThan(500 * 1024 * 1024);
    expect(estimateBytes(Array(10).fill(photo))).toBeLessThan(500 * 1024 * 1024);
  });
});
