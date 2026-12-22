/**
 * Prices are typed in lei ("1200" or "1200,50") and stored in bani.
 * Empty means no usual price; anything else unreadable is undefined.
 */
export function leiToBani(text: string): number | null | undefined {
  const value = text.trim().replace(/\s/g, '');
  if (value === '') return null;
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match) return undefined;
  const fraction = (match[2] ?? '').padEnd(2, '0');
  return Number(match[1]) * 100 + Number(fraction);
}

/** The reverse, for filling the form: 120050 → "1200,50", 120000 → "1200". */
export function baniToLei(bani: number | null): string {
  if (bani === null) return '';
  const lei = Math.floor(bani / 100);
  const rest = bani % 100;
  return rest === 0 ? String(lei) : `${lei},${String(rest).padStart(2, '0')}`;
}

/** A whole number typed in a field; empty is null, junk is undefined. */
export function wholeOrEmpty(text: string): number | null | undefined {
  const value = text.trim();
  if (value === '') return null;
  return /^\d{1,6}$/.test(value) ? Number(value) : undefined;
}
