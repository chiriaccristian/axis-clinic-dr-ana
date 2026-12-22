import { ro } from './ro';

export type MessageKey = keyof typeof ro;

/** Romanian is the default and, for now, only language. */
const messages: Record<string, string> = ro;

/**
 * Looks up a UI text by key and fills `{name}` placeholders.
 * Unknown placeholders stay in place, so a missing value is visible.
 */
export function t(
  key: MessageKey,
  params: Record<string, string | number> = {},
): string {
  return messages[key].replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** For texts keyed by a value from the API, such as an error code. */
export function hasMessage(key: string): key is MessageKey {
  return key in messages;
}

/** The text for an API error code, falling back to a generic message. */
export function errorMessage(code: string): string {
  const key = `error.${code}`;
  return hasMessage(key) ? t(key) : t('error.generic');
}

/** Dr. Ana works in Romania: dates and times are always shown in its zone. */
export const DEFAULT_TIME_ZONE = 'Europe/Bucharest';

function toDate(value: string | Date): Date {
  return typeof value === 'string' ? new Date(value) : value;
}

/** For example "marți, 22 decembrie 2026". */
export function formatDate(
  value: string | Date,
  timeZone: string = DEFAULT_TIME_ZONE,
): string {
  return new Intl.DateTimeFormat('ro-RO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  }).format(toDate(value));
}

/** For example "09:30". */
export function formatTime(
  value: string | Date,
  timeZone: string = DEFAULT_TIME_ZONE,
): string {
  return new Intl.DateTimeFormat('ro-RO', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(toDate(value));
}

/** Sums are kept in bani; for example 12550 → "125,50 lei". */
export function formatMoney(bani: number): string {
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    minimumFractionDigits: 2,
  }).format(bani / 100);
}

/** A YYYY-MM key, for example "decembrie 2026". */
export function formatMonth(month: string): string {
  const [year, m] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('ro-RO', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, m - 1, 15)));
}

/** Day and short month, for example "22 dec.". */
export function formatShortDate(
  value: string | Date,
  timeZone: string = DEFAULT_TIME_ZONE,
): string {
  return new Intl.DateTimeFormat('ro-RO', {
    day: 'numeric',
    month: 'short',
    timeZone,
  }).format(toDate(value));
}
