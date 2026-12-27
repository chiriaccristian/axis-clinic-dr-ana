import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
} from 'node:crypto';
import type { PatientInput } from '@org/cabinet-models';

const VERSION = 'v1';

/** Fields that older records may still hold. */
interface LegacyFields {
  /** Merged into medicalNotes since they became one field. */
  allergies?: string | null;
  /** The paper photo consent date, dropped: the signed forms tell now. */
  photoConsentOn?: string | null;
}

/**
 * Records saved while allergies had their own field show them at the top
 * of the medical notes; the next save stores them there for good.
 */
function mergeAllergies(
  allergies: string | null | undefined,
  notes: string | null,
): string | null {
  if (!allergies) return notes;
  const line = `Alergii: ${allergies}`;
  return notes ? `${line}\n\n${notes}` : line;
}

/**
 * Reads CABINET_DATA_KEY: 32 random bytes in base64
 * (`openssl rand -base64 32`). Losing it loses every patient record, so
 * it lives in Secret Manager with a copy kept offline.
 */
export function readDataKey(value: string | undefined): Buffer {
  const key = Buffer.from(value ?? '', 'base64');
  if (key.length !== 32)
    throw new Error('CABINET_DATA_KEY must be 32 bytes in base64');
  return key;
}

/** Lower case, no diacritics, words of letters and digits. */
export function words(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** The last 9 digits, so 0712…, +40712… and 40712… match. */
function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, '').slice(-9);
}

const MIN_PREFIX = 2;
const MAX_PREFIX = 20;

/**
 * Encrypts patient records and makes their search hashes. Two keys are
 * derived from the one secret, so a leaked hash key never opens the data.
 */
export class PatientCrypto {
  private readonly dataKey: Buffer;
  private readonly searchKey: Buffer;

  constructor(secret: Buffer) {
    const derive = (info: string) =>
      Buffer.from(hkdfSync('sha256', secret, 'cabinet', info, 32));
    this.dataKey = derive('patient-data-v1');
    this.searchKey = derive('patient-search-v1');
  }

  /** The row's tenant and id are bound in, so a copied blob won't open elsewhere. */
  encrypt(input: PatientInput, tenantId: string, id: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.dataKey, iv);
    cipher.setAAD(Buffer.from(`${tenantId}:${id}`));
    const body = Buffer.concat([
      cipher.update(JSON.stringify(input), 'utf8'),
      cipher.final(),
    ]);
    return [VERSION, iv, cipher.getAuthTag(), body]
      .map((part) =>
        typeof part === 'string' ? part : part.toString('base64'),
      )
      .join('.');
  }

  decrypt(stored: string, tenantId: string, id: string): PatientInput {
    const [version, iv, tag, body] = stored.split('.');
    if (version !== VERSION || !iv || !tag || !body)
      throw new Error('Unknown patient data format');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.dataKey,
      Buffer.from(iv, 'base64'),
    );
    decipher.setAAD(Buffer.from(`${tenantId}:${id}`));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    const text = Buffer.concat([
      decipher.update(Buffer.from(body, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    // Records saved before a field existed read it as empty.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { allergies, photoConsentOn, ...record } = JSON.parse(
      text,
    ) as Partial<PatientInput> & LegacyFields;
    return {
      ...record,
      address: record.address ?? null,
      medicalNotes: mergeAllergies(allergies, record.medicalNotes ?? null),
    } as PatientInput;
  }

  private hash(kind: 'n' | 'p', tenantId: string, value: string): string {
    return createHmac('sha256', this.searchKey)
      .update(`${tenantId}:${kind}:${value}`)
      .digest('base64url')
      .slice(0, 22);
  }

  /** Hashes of every name word's prefixes, and of the phone. */
  searchHashes(input: PatientInput, tenantId: string): string[] {
    const hashes = new Set<string>();
    for (const word of words(`${input.lastName} ${input.firstName}`)) {
      const end = Math.min(word.length, MAX_PREFIX);
      for (let length = Math.min(MIN_PREFIX, end); length <= end; length++)
        hashes.add(this.hash('n', tenantId, word.slice(0, length)));
    }
    if (input.phone) {
      const digits = phoneDigits(input.phone);
      if (digits.length >= 6) hashes.add(this.hash('p', tenantId, digits));
    }
    return [...hashes];
  }

  /**
   * The hashes a query must all match: each word as a name prefix, or a
   * phone number when the query is mostly digits. Empty when too short.
   */
  queryHashes(query: string, tenantId: string): string[] {
    const digits = query.replace(/\D/g, '');
    if (digits.length >= 6 && !/\p{L}/u.test(query))
      return [this.hash('p', tenantId, phoneDigits(digits))];
    return words(query)
      .filter((word) => word.length >= MIN_PREFIX)
      .map((word) => this.hash('n', tenantId, word.slice(0, MAX_PREFIX)));
  }
}
