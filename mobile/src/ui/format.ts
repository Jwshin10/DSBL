import { AppState } from 'react-native';

import { tuning } from '@/core/tuning';

const IMPERIAL = /-(US|LR|MM)\b/i;

let imperialHere: boolean | null = null;
let numbers: Intl.NumberFormat | null = null;
const dates = new Map<string, Intl.DateTimeFormat>();
// Making these is slow, and they can only change in the phone's settings, so while the app is away.
AppState.addEventListener('change', () => {
  imperialHere = null;
  numbers = null;
  dates.clear();
});

const formatNumber = (n: number) => (numbers ??= new Intl.NumberFormat()).format(n);

const usesImperial = () => (imperialHere ??= IMPERIAL.test(Intl.DateTimeFormat().resolvedOptions().locale));

export function formatDistance(metres: number, imperial = usesImperial()): string {
  if (imperial) {
    const feet = whole(metres * 3.28084);
    return feet < 1000 ? `${feet} ft` : `${larger(metres / 1609.344)} mi`;
  }
  const near = whole(metres);
  return near < 1000 ? `${near} m` : `${larger(metres / 1000)} km`;
}

// The unit is chosen by the number as it will read, so there is no "1000 m" or "10.0 km".
const whole = (n: number) => (n < 100 ? Math.round(n) : roundTo(n, 10));

function larger(n: number): string {
  const tenths = n.toFixed(1);
  return Number(tenths) < 10 ? tenths : formatNumber(Math.round(n));
}

/** How much closer the user must get to open a place this far away. */
export const formatToGo = (metres: number) => formatDistance(Math.max(1, metres - tuning.unlockRadius));

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export function formatBytes(bytes: number): string {
  const kb = Math.ceil(bytes / 1024);
  if (kb < 1024) return `${kb} KB`;
  const mb = bytes / (1024 * 1024);
  if (Math.round(mb) < 1000) return `${Math.round(mb)} MB`;
  return `${(mb / 1024).toFixed(1)} GB`;
}

export function formatDate(ms: number, timeZone?: string): string {
  return format(ms, { dateStyle: 'long' }, timeZone);
}

export function formatMonth(ms: number): string {
  return format(ms, { month: 'long', year: 'numeric' });
}

export function formatDateTime(ms: number, timeZone?: string): string {
  return format(ms, { dateStyle: 'medium', timeStyle: 'short' }, timeZone);
}

export function formatTime(ms: number): string {
  return format(ms, { timeStyle: 'short' });
}

function format(ms: number, options: Intl.DateTimeFormatOptions, timeZone?: string): string {
  // What a friend's phone sent could be anything, and this fails for a date that can't be.
  if (Number.isNaN(new Date(ms).getTime())) return '';
  try {
    return formatter(ms, options, timeZone).format(ms);
  } catch {
    // An unknown time zone name.
    return formatter(ms, options).format(ms);
  }
}

function formatter(ms: number, options: Intl.DateTimeFormatOptions, timeZone?: string): Intl.DateTimeFormat {
  // Without a time zone it's the phone's, which can change by itself while travelling.
  const key = JSON.stringify([options, timeZone ?? [new Date().getTimezoneOffset(), new Date(ms).getTimezoneOffset()]]);
  let known = dates.get(key);
  if (!known) {
    known = new Intl.DateTimeFormat(undefined, { ...options, timeZone });
    dates.set(key, known);
  }
  return known;
}

export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
