/** Dr. Ana works in Romania: the agenda and the e-mail use its time. */
export const PRACTICE_TIME_ZONE = 'Europe/Bucharest';

/**
 * The agenda works in Bucharest time whatever the device's zone, so a
 * day starts at local midnight there, summer and winter.
 * Dates are "YYYY-MM-DD" keys, times "HH:MM".
 */
const parts = new Intl.DateTimeFormat('en-GB', {
  timeZone: PRACTICE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function wallClock(utcMs: number) {
  const get = (type: string) =>
    Number(parts.formatToParts(utcMs).find((p) => p.type === type)?.value);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Minutes the zone is ahead of UTC at that instant. */
function offsetAt(utcMs: number): number {
  const w = wallClock(utcMs);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
  return Math.round((asUtc - Math.floor(utcMs / 60_000) * 60_000) / 60_000);
}

/** A Bucharest date and time as a UTC ISO string. */
export function toUtcIso(date: string, time: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, min);
  let result = guess - offsetAt(guess) * 60_000;
  // Near a DST change the offset at the result can differ: settle on it.
  result = guess - offsetAt(result) * 60_000;
  return new Date(result).toISOString();
}

/** The Bucharest date of an instant. */
export function dateKey(value: string | Date): string {
  const w = wallClock(new Date(value).getTime());
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

/** The Bucharest time of an instant. */
export function timeKey(value: string | Date): string {
  const w = wallClock(new Date(value).getTime());
  return `${pad(w.hour)}:${pad(w.minute)}`;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Monday of the week that holds `date`. */
export function weekStart(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

/** [start of `date`, start of `date` + days) in Bucharest, as UTC ISO. */
export function range(date: string, days: number) {
  return {
    from: toUtcIso(date, '00:00'),
    to: toUtcIso(addDays(date, days), '00:00'),
  };
}

/** Whole minutes between two ISO instants. */
export function minutesBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 60_000);
}
