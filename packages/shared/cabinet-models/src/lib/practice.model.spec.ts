import {
  EMPTY_PRACTICE_PROFILE,
  parsePracticeProfile,
} from './practice.model.js';

describe('parsePracticeProfile', () => {
  it('reads an empty body as an empty profile', () => {
    expect(parsePracticeProfile(null)).toEqual({
      ok: true,
      value: EMPTY_PRACTICE_PROFILE,
    });
  });

  it('trims every field and turns blanks into null', () => {
    expect(
      parsePracticeProfile({
        legalName: ' Cabinet Exemplu S.R.L. ',
        taxId: '12345678',
        tradeRegister: 'J00/000/2026',
        address: 'Str. Exemplu nr. 1, Galați',
        phone: '0700 000 000',
        doctorName: 'Dr. Maria Exemplu',
        doctorTitle: '  ',
        brandName: ' Clinica Exemplu by Dr. Maria ',
        contactEmail: 'contact@example.com',
        signOffName: 'Dr. Maria',
      }),
    ).toEqual({
      ok: true,
      value: {
        legalName: 'Cabinet Exemplu S.R.L.',
        taxId: '12345678',
        tradeRegister: 'J00/000/2026',
        address: 'Str. Exemplu nr. 1, Galați',
        phone: '0700 000 000',
        doctorName: 'Dr. Maria Exemplu',
        doctorTitle: null,
        brandName: 'Clinica Exemplu by Dr. Maria',
        contactEmail: 'contact@example.com',
        signOffName: 'Dr. Maria',
      },
    });
  });

  it('names the field that is invalid', () => {
    expect(parsePracticeProfile({ taxId: 'x'.repeat(21) })).toEqual({
      ok: false,
      code: 'invalid_practice_taxId',
    });
    expect(parsePracticeProfile({ doctorName: 5 })).toEqual({
      ok: false,
      code: 'invalid_practice_doctorName',
    });
    expect(parsePracticeProfile({ contactEmail: 'nu-e-adresa' })).toEqual({
      ok: false,
      code: 'invalid_practice_contactEmail',
    });
  });
});
