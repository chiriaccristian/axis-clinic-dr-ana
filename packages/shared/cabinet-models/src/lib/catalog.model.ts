import {
  asRecord,
  fail,
  ok,
  optionalText,
  requiredText,
  wholeNumber,
  type Parsed,
} from './validation.js';

/** A place where Dr. Ana works: a partner clinic or her own practice. */
export interface Location {
  id: string;
  name: string;
  address: string | null;
  /** A Google Maps link sent in the evening e-mail. */
  mapsUrl: string | null;
  /** #rrggbb, to tell locations apart in the agenda. */
  color: string;
  active: boolean;
}

export type LocationInput = Omit<Location, 'id'>;

/** The two lines of work. */
export const PRACTICE_LINES = ['surgery', 'aesthetic'] as const;
export type PracticeLine = (typeof PRACTICE_LINES)[number];

/** Something Dr. Ana does: its line, usual length, price and follow-up. */
export interface Procedure {
  id: string;
  name: string;
  line: PracticeLine;
  durationMin: number;
  /** Usual price in bani, or null when it varies. */
  priceBani: number | null;
  /** Days after which the patient should come back, or null. */
  recallDays: number | null;
  active: boolean;
}

export type ProcedureInput = Omit<Procedure, 'id'>;

const COLOR = /^#[0-9a-f]{6}$/i;
export const DEFAULT_LOCATION_COLOR = '#62303f';

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function flag(value: unknown): boolean | null {
  if (value === undefined) return true;
  return typeof value === 'boolean' ? value : null;
}

export function parseLocationInput(input: unknown): Parsed<LocationInput> {
  const body = asRecord(input);
  const name = requiredText(body['name'], 120);
  if (!name) return fail('invalid_name');
  const address = optionalText(body['address'], 300);
  if (address === undefined) return fail('invalid_address');
  const mapsUrl = optionalText(body['mapsUrl'], 500);
  if (mapsUrl === undefined || (mapsUrl !== null && !isHttpsUrl(mapsUrl)))
    return fail('invalid_maps_url');
  const color =
    body['color'] === undefined ? DEFAULT_LOCATION_COLOR : body['color'];
  if (typeof color !== 'string' || !COLOR.test(color))
    return fail('invalid_color');
  const active = flag(body['active']);
  if (active === null) return fail('invalid_active');
  return ok({ name, address, mapsUrl, color: color.toLowerCase(), active });
}

/** 5 minutes to 12 hours. */
export const MAX_DURATION_MIN = 720;
/** Up to 1,000,000 lei. */
export const MAX_PRICE_BANI = 100_000_000;
/** Up to 5 years. */
export const MAX_RECALL_DAYS = 1825;

function optionalNumber(
  value: unknown,
  min: number,
  max: number,
): number | null | undefined {
  if (value === undefined || value === null) return null;
  return wholeNumber(value, min, max) ?? undefined;
}

export function parseProcedureInput(input: unknown): Parsed<ProcedureInput> {
  const body = asRecord(input);
  const name = requiredText(body['name'], 120);
  if (!name) return fail('invalid_name');
  const line = body['line'];
  if (!PRACTICE_LINES.includes(line as PracticeLine))
    return fail('invalid_line');
  const durationMin = wholeNumber(body['durationMin'], 5, MAX_DURATION_MIN);
  if (durationMin === null) return fail('invalid_duration');
  const priceBani = optionalNumber(body['priceBani'], 0, MAX_PRICE_BANI);
  if (priceBani === undefined) return fail('invalid_price');
  const recallDays = optionalNumber(body['recallDays'], 1, MAX_RECALL_DAYS);
  if (recallDays === undefined) return fail('invalid_recall');
  const active = flag(body['active']);
  if (active === null) return fail('invalid_active');
  return ok({
    name,
    line: line as PracticeLine,
    durationMin,
    priceBani,
    recallDays,
    active,
  });
}
