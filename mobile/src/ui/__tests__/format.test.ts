import { formatDate, formatDateTime, formatDistance, formatMonth, formatTime } from '../format';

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

test('long distances keep their separators', () => {
  expect(formatDistance(8_853_400, false)).toBe(`${(8853).toLocaleString()} km`);
});
