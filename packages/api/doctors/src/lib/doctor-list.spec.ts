import {
  parseDoctorList,
  planDoctorListImport,
  validateDoctorInput,
} from '@org/models';

// Fictional names only.
describe('parseDoctorList', () => {
  it('reads one name per line, skipping titles and repeats', () => {
    const parsed = parseDoctorList(
      [
        'Lista Doctori',
        '',
        'Doctor\tPacient\tTehnician 1',
        'Dr. Test Unu',
        'Dr. Test Doi\t\t',
        'Clinica Test (Iași)',
        'dr. test  unu',
      ].join('\n'),
    );
    expect(parsed.names).toEqual([
      'Dr. Test Unu',
      'Dr. Test Doi',
      'Clinica Test (Iași)',
    ]);
    expect(parsed.repeated).toEqual([
      { line: 7, name: 'dr. test unu', sameAsLine: 4 },
    ]);
    expect(parsed.skipped.map((s) => s.line)).toEqual([1, 3]);
  });
});

describe('planDoctorListImport', () => {
  it('splits new names from known doctors', () => {
    const plan = planDoctorListImport(
      [{ id: '1', name: 'Dr. Test Unu', active: false }],
      ['DR. TEST UNU', 'Dr. Nou', 'dr. nou'],
    );
    expect(plan.create).toEqual(['Dr. Nou']);
    expect(plan.existing.map((d) => d.id)).toEqual(['1']);
  });
});

describe('validateDoctorInput', () => {
  it('cleans fields and checks contact formats', () => {
    expect(
      validateDoctorInput({
        name: ' Dr.  Test ',
        clinic: '',
        email: ' A@B.ro ',
        phone: '+40 700 000 000',
      }),
    ).toEqual({
      ok: true,
      value: {
        name: 'Dr. Test',
        clinic: null,
        email: 'a@b.ro',
        phone: '+40 700 000 000',
      },
    });
    expect(validateDoctorInput({ name: 'X', email: 'x' })).toEqual({
      ok: false,
      error: 'invalid_email',
    });
    expect(validateDoctorInput({}, { partial: true })).toEqual({
      ok: true,
      value: {},
    });
  });
});
