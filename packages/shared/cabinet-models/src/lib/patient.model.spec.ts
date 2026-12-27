import {
  MEDICAL_NOTES_MAX,
  parsePatientInput,
  patientFieldErrors,
} from './patient.model.js';

const today = new Date('2026-12-22T10:00:00Z');
const valid = {
  lastName: ' Popescu ',
  firstName: 'Ioana',
  phone: '0712345678',
  email: 'ioana@example.com',
  birthDate: '1990-02-28',
};

function code(input: Record<string, unknown>): string | null {
  const parsed = parsePatientInput({ ...valid, ...input }, today);
  return parsed.ok ? null : parsed.code;
}

describe('parsePatientInput', () => {
  it('keeps the required fields and fills the optional ones with null', () => {
    expect(parsePatientInput(valid, today)).toEqual({
      ok: true,
      value: {
        lastName: 'Popescu',
        firstName: 'Ioana',
        phone: '0712345678',
        email: 'ioana@example.com',
        birthDate: '1990-02-28',
        address: null,
        medicalNotes: null,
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
        medicalNotes: 'Hipertensiune',
      },
      today,
    );
    expect(parsed).toMatchObject({
      ok: true,
      value: {
        email: 'ioana@example.com',
        birthDate: '1990-02-28',
        address: 'Str. Exemplu nr. 1, Galați',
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
    expect(code({ phone: ' ' })).toBe('missing_phone');
    expect(code({ email: null })).toBe('missing_email');
    expect(code({ birthDate: undefined })).toBe('missing_birth_date');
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
    expect(code({ medicalNotes: 'x'.repeat(MEDICAL_NOTES_MAX + 1) })).toBe(
      'invalid_medical_notes',
    );
    expect(code({ medicalNotes: 1 })).toBe('invalid_medical_notes');
  });
});

describe('patientFieldErrors', () => {
  it('lists every missing field at once, in form order', () => {
    const errors = patientFieldErrors({ address: 3 }, today);
    expect(Object.entries(errors)).toEqual([
      ['lastName', 'invalid_last_name'],
      ['firstName', 'invalid_first_name'],
      ['phone', 'missing_phone'],
      ['email', 'missing_email'],
      ['birthDate', 'missing_birth_date'],
      ['address', 'invalid_address'],
    ]);
  });

  it('is empty for a complete patient', () => {
    expect(patientFieldErrors(valid)).toEqual({});
  });
});
