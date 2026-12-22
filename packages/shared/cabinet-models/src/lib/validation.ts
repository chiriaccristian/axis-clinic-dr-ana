/** The result of checking input from a form or request body. */
export type Parsed<T> = { ok: true; value: T } | { ok: false; code: string };

export function ok<T>(value: T): Parsed<T> {
  return { ok: true, value };
}

export function fail<T>(code: string): Parsed<T> {
  return { ok: false, code };
}

export function asRecord(input: unknown): Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
}

/** Trimmed text of 1..max characters, or null when it is not one. */
export function requiredText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length > 0 && text.length <= max ? text : null;
}

/**
 * Optional trimmed text: undefined/null/'' mean "none" (null); anything
 * else must be text of at most `max` characters, otherwise `undefined`.
 */
export function optionalText(
  value: unknown,
  max: number,
): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (text.length === 0) return null;
  return text.length <= max ? text : undefined;
}

/** A whole number in [min, max], or null. */
export function wholeNumber(
  value: unknown,
  min: number,
  max: number,
): number | null {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
    ? value
    : null;
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}
