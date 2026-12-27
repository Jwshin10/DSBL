const IMPERIAL = /-(US|LR|MM)\b/i;

function locale(): string {
  return Intl.DateTimeFormat().resolvedOptions().locale;
}

export function formatDistance(metres: number, imperial = IMPERIAL.test(locale())): string {
  if (imperial) {
    const feet = metres * 3.28084;
    if (feet < 1000) return `${roundTo(feet, 10)} ft`;
    const miles = metres / 1609.344;
    return `${miles < 10 ? miles.toFixed(1) : Math.round(miles).toLocaleString()} mi`;
  }
  if (metres < 1000) return `${metres < 100 ? Math.round(metres) : roundTo(metres, 10)} m`;
  const km = metres / 1000;
  return `${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString()} km`;
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export function formatBytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.ceil(bytes / 1024)} KB`;
  if (mb < 1000) return `${Math.round(mb)} MB`;
  return `${(mb / 1024).toFixed(1)} GB`;
}

export function formatDate(ms: number, timeZone?: string): string {
  return format(ms, { dateStyle: 'long' }, timeZone);
}

/** "May 2023", or "May 2019 – June 2023". */
export function formatMonths(from: number, to: number): string {
  const [a, b] = [from, to].map((ms) => format(ms, { month: 'long', year: 'numeric' }));
  return a === b ? a! : `${a} – ${b}`;
}

export function formatDateTime(ms: number, timeZone?: string): string {
  return format(ms, { dateStyle: 'medium', timeStyle: 'short' }, timeZone);
}

export function formatTime(ms: number): string {
  return format(ms, { timeStyle: 'short' });
}

function format(ms: number, options: Intl.DateTimeFormatOptions, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, { ...options, timeZone }).format(ms);
  } catch {
    // An unknown time zone name.
    return new Intl.DateTimeFormat(undefined, options).format(ms);
  }
}

export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
