import { time } from './tuning';

const EARLIEST = Date.UTC(1990, 0, 1);

/** False when the date is missing, in the future or before 1990, so the user must supply one. */
export function plausibleDate(capturedAt: number | null, now: number): capturedAt is number {
  if (capturedAt === null || !Number.isFinite(capturedAt)) return false;
  // A minute of slack for clocks that disagree.
  return capturedAt >= EARLIEST && capturedAt <= now + time.MINUTE;
}

export type DateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

/** Local date parts to UTC milliseconds, or null if that date doesn't exist. */
export function partsToTime(p: DateParts): number | null {
  const date = new Date(p.year, p.month - 1, p.day, p.hour, p.minute);
  if (
    date.getFullYear() !== p.year ||
    date.getMonth() !== p.month - 1 ||
    date.getDate() !== p.day ||
    p.hour < 0 ||
    p.hour > 23 ||
    p.minute < 0 ||
    p.minute > 59
  ) {
    return null;
  }
  return date.getTime();
}

export function timeToParts(ms: number): DateParts {
  const d = new Date(ms);
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
    hour: d.getHours(),
    minute: d.getMinutes(),
  };
}

/** The calendar day in a time zone, as YYYY-MM-DD. Correct on daylight saving days. */
export function dayKey(ms: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export type Ago = { unit: 'today' | 'day' | 'week' | 'month' | 'year'; count: number };

/** How long ago something was, in the largest sensible unit. */
export function howLongAgo(then: number, now: number): Ago {
  const days = Math.floor((now - then) / time.DAY);
  if (days < 1) return { unit: 'today', count: 0 };
  if (days < 7) return { unit: 'day', count: days };
  if (days < 30) return { unit: 'week', count: Math.floor(days / 7) };
  if (days < 365) return { unit: 'month', count: Math.floor(days / 30) };
  return { unit: 'year', count: calendarYears(then, now) || 1 };
}

// By the calendar: two years can be 730 days, which is less than two of 365.25.
function calendarYears(then: number, now: number): number {
  const a = new Date(then);
  const b = new Date(now);
  const early = b.getMonth() - a.getMonth() || b.getDate() - a.getDate();
  return b.getFullYear() - a.getFullYear() - (early < 0 ? 1 : 0);
}

/** A copy in the order things were captured, oldest first. */
export function oldestFirst<T extends { capturedAt: number }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.capturedAt - b.capturedAt);
}
