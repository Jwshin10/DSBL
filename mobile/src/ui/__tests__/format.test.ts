import { formatBytes, formatDate, formatDateTime, formatDistance, formatMonth, formatTime } from '../format';

const AT = Date.UTC(2025, 5, 15, 23, 30);

test('dates look the same however often and in whatever order they are asked for', () => {
  const plain = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, options).format(AT);
  for (let i = 0; i < 2; i++) {
    expect(formatDate(AT, 'Asia/Seoul')).toBe(plain({ dateStyle: 'long', timeZone: 'Asia/Seoul' }));
    expect(formatDate(AT, 'America/New_York')).toBe(plain({ dateStyle: 'long', timeZone: 'America/New_York' }));
    expect(formatDate(AT)).toBe(plain({ dateStyle: 'long' }));
    expect(formatDate(AT, 'Not/AZone')).toBe(formatDate(AT));
    expect(formatDateTime(AT)).toBe(plain({ dateStyle: 'medium', timeStyle: 'short' }));
    expect(formatTime(AT)).toBe(plain({ timeStyle: 'short' }));
    expect(formatMonth(AT)).toBe(plain({ month: 'long', year: 'numeric' }));
  }
});

test('a date that can’t be is left out instead of failing', () => {
  for (const bad of [9e15, -9e15, NaN]) expect(formatDate(bad, 'Asia/Seoul')).toBe('');
});

test('long distances keep their separators', () => {
  expect(formatDistance(8_853_400, false)).toBe(`${(8853).toLocaleString()} km`);
});

// Metres in this many feet or miles.
const feet = (n: number) => n / 3.28084;
const miles = (n: number) => n * 1609.344;

test.each([
  [994, false, '990 m'],
  [996, false, '1.0 km'],
  [999.9, false, '1.0 km'],
  [9_940, false, '9.9 km'],
  [9_960, false, '10 km'],
  [feet(994), true, '990 ft'],
  [feet(996), true, '0.2 mi'],
  [miles(9.94), true, '9.9 mi'],
  [miles(9.96), true, '10 mi'],
])('%d m reads like its neighbours', (metres, imperial, text) => {
  expect(formatDistance(metres, imperial)).toBe(text);
});

test.each([
  [1023 * 1024, '1023 KB'],
  [1024 * 1024 - 1, '1 MB'],
  [999.4 * 1024 * 1024, '999 MB'],
  [999.6 * 1024 * 1024, '1.0 GB'],
])('%d bytes reads like its neighbours', (bytes, text) => {
  expect(formatBytes(bytes)).toBe(text);
});
