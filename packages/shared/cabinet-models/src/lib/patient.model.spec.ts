import { parsePatientInput } from './patient.model.js';

const today = new Date('2026-12-22T10:00:00Z');
const valid = { lastName: ' Popescu ', firstName: 'Ioana' };

function code(input: Record<string, unknown>): string | null {
  const parsed = parsePatientInput({ ...valid, ...input }, today);
  return parsed.ok ? null : parsed.code;
}

describe('parsePatientInput', () => {
  it('keeps names and fills the optional fields with null', () => {
    expect(parsePatientInput(valid, today)).toEqual({
      ok: true,
      value: {
        lastName: 'Popescu',
        firstName: 'Ioana',
        phone: null,
        email: null,
        birthDate: null,
        address: null,
        allergies: null,
        medicalNotes: null,
        photoConsentOn: null,
      },
    });
  });

  it('accepts every field when valid', () => {
    const parsed = parsePatientInput(
      {
        ...valid,
        phone: '+40 712 345 678',
        email: 'Ioana@Example.com',
        birthDate: '1990-02-28',
        address: ' Str. Exemplu nr. 1, Galați ',
        allergies: 'Penicilină',
        medicalNotes: 'Hipertensiune',
        photoConsentOn: '2026-12-01',
      },
      today,
    );
    expect(parsed).toMatchObject({
      ok: true,
      value: {
        email: 'ioana@example.com',
        birthDate: '1990-02-28',
        address: 'Str. Exemplu nr. 1, Galați',
        photoConsentOn: '2026-12-01',
      },
    });
  });

  it('uses today when no date is given', () => {
    expect(parsePatientInput(valid).ok).toBe(true);
  });

  it('refuses each invalid field with its own code', () => {
    expect(parsePatientInput(null, today)).toEqual({
      ok: false,
      code: 'invalid_last_name',
    });
    expect(code({ firstName: ' ' })).toBe('invalid_first_name');
    expect(code({ phone: 'abc' })).toBe('invalid_phone');
    expect(code({ phone: 7 })).toBe('invalid_phone');
    expect(code({ email: 'nu-e-email' })).toBe('invalid_email');
    expect(code({ email: 3 })).toBe('invalid_email');
    expect(code({ birthDate: '1990-02-30' })).toBe('invalid_birth_date');
    expect(code({ birthDate: '1899-12-31' })).toBe('invalid_birth_date');
    expect(code({ birthDate: '2027-01-01' })).toBe('invalid_birth_date');
    expect(code({ birthDate: '01.02.1990' })).toBe('invalid_birth_date');
    expect(code({ birthDate: 1990 })).toBe('invalid_birth_date');
    expect(code({ address: 'x'.repeat(301) })).toBe('invalid_address');
    expect(code({ address: 3 })).toBe('invalid_address');
    expect(code({ allergies: 'x'.repeat(2001) })).toBe('invalid_allergies');
    expect(code({ medicalNotes: 1 })).toBe('invalid_medical_notes');
    expect(code({ photoConsentOn: '2026-02-30' })).toBe(
      'invalid_photo_consent',
    );
    expect(code({ photoConsentOn: '2999-01-01' })).toBe(
      'invalid_photo_consent',
    );
    expect(code({ photoConsentOn: 5 })).toBe('invalid_photo_consent');
  });
});
