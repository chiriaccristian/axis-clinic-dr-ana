import { randomBytes } from 'node:crypto';
import type { PatientInput } from '@org/cabinet-models';
import { PatientCrypto, readDataKey, words } from './patient-crypto';

const tenant = '00000000-0000-4000-8000-000000000001';
const otherTenant = '00000000-0000-4000-8000-000000000002';
const id = '00000000-0000-4000-8000-0000000000aa';
const patient: PatientInput = {
  lastName: 'Ionescu-Pătrașcu',
  firstName: 'Ana Maria',
  phone: '0712 345 678',
  email: null,
  birthDate: '1990-01-01',
  address: 'Str. Exemplu nr. 1',
  medicalNotes: 'Alergii: penicilină',
  photoConsentOn: null,
};

describe('readDataKey', () => {
  it('needs 32 bytes in base64', () => {
    const key = randomBytes(32);
    expect(readDataKey(key.toString('base64')).equals(key)).toBe(true);
    expect(() => readDataKey(undefined)).toThrow('CABINET_DATA_KEY');
    expect(() => readDataKey('c2hvcnQ=')).toThrow('CABINET_DATA_KEY');
  });
});

describe('words', () => {
  it('drops case, diacritics and punctuation', () => {
    expect(words(' Ionescu-Pătrașcu, ANA ')).toEqual([
      'ionescu',
      'patrascu',
      'ana',
    ]);
  });
});

describe('PatientCrypto', () => {
  const crypto = new PatientCrypto(randomBytes(32));

  it('reads a record saved before the photo consent field as without consent', () => {
    const { photoConsentOn, ...older } = patient;
    expect(photoConsentOn).toBeNull();
    const stored = crypto.encrypt(older as PatientInput, tenant, id);
    expect(crypto.decrypt(stored, tenant, id).photoConsentOn).toBeNull();
  });

  it('reads a record saved before the address field as without address', () => {
    const { address, ...older } = patient;
    expect(address).not.toBeNull();
    const stored = crypto.encrypt(older as PatientInput, tenant, id);
    expect(crypto.decrypt(stored, tenant, id).address).toBeNull();
  });

  it('moves allergies saved in their own field to the top of the medical notes', () => {
    const older = (extra: object) =>
      crypto.decrypt(
        crypto.encrypt({ ...patient, ...extra } as PatientInput, tenant, id),
        tenant,
        id,
      );
    const both = older({ allergies: 'Penicilină', medicalNotes: 'Diabet' });
    expect(both.medicalNotes).toBe('Alergii: Penicilină\n\nDiabet');
    expect(both).not.toHaveProperty('allergies');
    expect(
      older({ allergies: 'Penicilină', medicalNotes: null }).medicalNotes,
    ).toBe('Alergii: Penicilină');
    expect(
      older({ allergies: null, medicalNotes: 'Diabet' }).medicalNotes,
    ).toBe('Diabet');
    const { medicalNotes, ...noNotes } = patient;
    expect(medicalNotes).not.toBeNull();
    expect(
      older({ ...noNotes, medicalNotes: undefined }).medicalNotes,
    ).toBeNull();
  });

  it('round-trips a record without the text in the stored form', () => {
    const stored = crypto.encrypt(patient, tenant, id);
    expect(stored.startsWith('v1.')).toBe(true);
    expect(stored).not.toContain('Ionescu');
    expect(crypto.decrypt(stored, tenant, id)).toEqual(patient);
    // A fresh IV each time.
    expect(crypto.encrypt(patient, tenant, id)).not.toBe(stored);
  });

  it('refuses a blob moved to another row, tampered or unknown', () => {
    const stored = crypto.encrypt(patient, tenant, id);
    expect(() => crypto.decrypt(stored, otherTenant, id)).toThrow();
    const parts = stored.split('.');
    parts[3] = Buffer.from('altceva').toString('base64');
    expect(() => crypto.decrypt(parts.join('.'), tenant, id)).toThrow();
    expect(() => crypto.decrypt('v2.a.b.c', tenant, id)).toThrow('format');
    expect(() => crypto.decrypt('v1.a', tenant, id)).toThrow('format');
    expect(() =>
      new PatientCrypto(randomBytes(32)).decrypt(stored, tenant, id),
    ).toThrow();
  });

  it('finds a patient by name prefixes in any order and by phone', () => {
    const stored = new Set(crypto.searchHashes(patient, tenant));
    const matches = (query: string) => {
      const wanted = crypto.queryHashes(query, tenant);
      return wanted.length > 0 && wanted.every((hash) => stored.has(hash));
    };
    expect(matches('ion')).toBe(true);
    expect(matches('patrascu ana')).toBe(true);
    expect(matches('Ana Ion')).toBe(true);
    expect(matches('+40 712 345 678')).toBe(true);
    expect(matches('0712345678')).toBe(true);
    expect(matches('ionescu maria')).toBe(true);
    expect(matches('popescu')).toBe(false);
    expect(matches('0799999999')).toBe(false);
    expect(matches('a')).toBe(false);
  });

  it('keeps hashes apart between practices and handles short input', () => {
    const mine = crypto.searchHashes(patient, tenant);
    const theirs = new Set(crypto.searchHashes(patient, otherTenant));
    expect(mine.some((hash) => theirs.has(hash))).toBe(false);
    const short = crypto.searchHashes(
      { ...patient, lastName: 'X', firstName: 'Y', phone: '123' },
      tenant,
    );
    expect(short).toHaveLength(2);
    expect(
      crypto.searchHashes({ ...patient, phone: null }, tenant).length,
    ).toBeLessThan(mine.length);
  });
});
