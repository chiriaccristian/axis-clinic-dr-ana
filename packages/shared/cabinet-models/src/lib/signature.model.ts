import { asRecord, fail, ok, type Parsed } from './validation.js';

/** The logged-in user's saved signature, as Settings shows it. */
export interface SignatureSettings {
  /** A PNG data URL; null until one is drawn. */
  image: string | null;
  /** When it was last saved (UTC ISO). */
  updatedAt: string | null;
}

export const SIGNATURE_PREFIX = 'data:image/png;base64,';
/** A drawn signature is a few KB; this leaves room and stays under the 100 KB body limit. */
export const SIGNATURE_MAX_CHARS = 80_000;

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
/** The first bytes of every PNG file, as base64. */
const PNG_MAGIC = 'iVBORw0KGgo';

/** `{ image }` must be a PNG data URL of a sane size. */
export function parseSignatureImage(input: unknown): Parsed<string> {
  const image = asRecord(input)['image'];
  if (
    typeof image !== 'string' ||
    image.length > SIGNATURE_MAX_CHARS ||
    !image.startsWith(SIGNATURE_PREFIX)
  )
    return fail('invalid_signature');
  const data = image.slice(SIGNATURE_PREFIX.length);
  if (!BASE64.test(data) || !data.startsWith(PNG_MAGIC))
    return fail('invalid_signature');
  return ok(image);
}
