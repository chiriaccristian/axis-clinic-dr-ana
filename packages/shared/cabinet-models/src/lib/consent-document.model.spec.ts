import {
  allowsPublishing,
  isCodeField,
  isRefused,
  isShown,
  medicalNoteTexts,
  missingAnswers,
  parseConsentAnswers,
  parseCopyEmail,
  patientCode,
  prefillAnswers,
  recordCode,
  signatureBlocks,
  withFormNotes,
} from './consent-document.model.js';
import {
  parseConsentTemplateBody,
  type ConsentTemplateBody,
} from './consent-template.model.js';

function form(): ConsentTemplateBody {
  const parsed = parseConsentTemplateBody({
    sections: [
      {
        id: 'consimtamant',
        title: 'Consimțământ',
        blocks: [
          { type: 'text', id: 'info', text: 'Informare.' },
          {
            type: 'field',
            id: 'pacient',
            label: 'Pacient',
            by: 'patient',
            stage: 'before',
            prefill: 'patient.name',
            required: true,
          },
          {
            type: 'field',
            id: 'nastere',
            label: 'Data nașterii',
            by: 'patient',
            stage: 'before',
            prefill: 'patient.birthDate',
          },
          {
            type: 'field',
            id: 'adresa',
            label: 'Adresa',
            by: 'patient',
            stage: 'before',
            prefill: 'patient.address',
          },
          {
            type: 'field',
            id: 'azi',
            label: 'Data',
            by: 'doctor',
            stage: 'before',
            prefill: 'today',
          },
          {
            type: 'field',
            id: 'cod',
            label: 'Cod fișier/dosar',
            by: 'doctor',
            stage: 'before',
            prefill: 'document.code',
          },
          {
            type: 'choice',
            id: 'decizie',
            label: 'Decizia',
            by: 'patient',
            stage: 'before',
            required: true,
            options: [
              { id: 'acord', label: 'Accept' },
              { id: 'refuz', label: 'Refuz', refuses: true },
            ],
          },
          {
            type: 'field',
            id: 'plan',
            label: 'Plan',
            by: 'doctor',
            stage: 'before',
            required: true,
          },
          {
            type: 'signature',
            id: 'semn',
            label: 'Semnătura',
            by: 'patient',
            stage: 'before',
          },
        ],
      },
      {
        id: 'post',
        title: 'După',
        blocks: [
          {
            type: 'multi',
            id: 'zone',
            label: 'Zone',
            by: 'doctor',
            stage: 'after',
            options: [
              { id: 'a', label: 'A' },
              { id: 'b', label: 'B' },
            ],
          },
          {
            type: 'field',
            id: 'distribuitor',
            label: 'Distribuitor',
            by: 'doctor',
            stage: 'after',
            defaultValue: 'Distribuitor Exemplu',
          },
        ],
      },
    ],
  });
  if (!parsed.ok) throw new Error(parsed.code);
  return parsed.value;
}

describe('prefillAnswers', () => {
  it('copies patient data, today and default texts', () => {
    expect(
      prefillAnswers(form(), {
        name: 'Popescu Ioana',
        birthDate: '1990-02-28',
        address: null,
        today: '27.12.2026',
        code: 'P0042-03',
      }),
    ).toEqual({
      pacient: 'Popescu Ioana',
      nastere: '28.02.1990',
      azi: '27.12.2026',
      cod: 'P0042-03',
      distribuitor: 'Distribuitor Exemplu',
    });
    expect(
      prefillAnswers(form(), {
        name: 'X',
        birthDate: 'altfel',
        address: 'Str. Exemplu 1',
        today: 't',
        code: 'c',
      }),
    ).toMatchObject({ nastere: 'altfel', adresa: 'Str. Exemplu 1' });
  });
});

describe('recordCode and isCodeField', () => {
  it('pads the patient number and the form sequence', () => {
    expect(recordCode(42, 3)).toBe('P0042-03');
    expect(recordCode(1, 1)).toBe('P0001-01');
    expect(recordCode(12345, 123)).toBe('P12345-123');
    expect(patientCode(7)).toBe('P0007');
  });

  it('knows the code field', () => {
    const blocks = form().sections[0].blocks;
    expect(blocks.filter(isCodeField).map((b) => b.id)).toEqual(['cod']);
  });
});

describe('parseConsentAnswers', () => {
  it('keeps answers that fit the blocks of the stage', () => {
    expect(
      parseConsentAnswers(form(), 'before', {
        decizie: 'acord',
        plan: ' 2 ml ',
      }),
    ).toEqual({ ok: true, value: { decizie: 'acord', plan: '2 ml' } });
    expect(parseConsentAnswers(form(), 'after', { zone: ['a', 'b'] })).toEqual({
      ok: true,
      value: { zone: ['a', 'b'] },
    });
    expect(parseConsentAnswers(form(), 'before', { decizie: '' })).toEqual({
      ok: true,
      value: { decizie: '' },
    });
  });

  it('refuses answers that do not fit', () => {
    const refused: [Parameters<typeof parseConsentAnswers>[1], object][] = [
      ['before', { necunoscut: 'x' }],
      ['before', { info: 'x' }],
      ['before', { cod: 'P9999-99' }],
      ['before', { zone: ['a'] }],
      ['before', { decizie: 'poate' }],
      ['before', { decizie: 1 }],
      ['before', { plan: 'x'.repeat(4001) }],
      ['after', { zone: 'a' }],
      ['after', { zone: ['c'] }],
      ['after', { zone: ['a', 'a'] }],
    ];
    for (const [stage, input] of refused)
      expect(parseConsentAnswers(form(), stage, input)).toEqual({
        ok: false,
        code: 'invalid_answers',
      });
  });
});

describe('missingAnswers and isRefused', () => {
  it('lists required blocks still empty, by who fills them', () => {
    expect(missingAnswers(form(), {}, 'before')).toEqual([
      'pacient',
      'decizie',
      'plan',
    ]);
    expect(
      missingAnswers(form(), { pacient: 'X' }, 'before', 'patient'),
    ).toEqual(['decizie']);
    expect(missingAnswers(form(), {}, 'after')).toEqual([]);
  });

  it('tells a refusal from a consent', () => {
    expect(isRefused(form(), { decizie: 'refuz' })).toBe(true);
    expect(isRefused(form(), { decizie: 'acord' })).toBe(false);
    expect(signatureBlocks(form()).map((b) => b.id)).toEqual(['semn']);
  });
});

describe('allowsPublishing', () => {
  const images = (): ConsentTemplateBody => {
    const parsed = parseConsentTemplateBody({
      sections: [
        {
          id: 'imagini',
          title: 'Imagini',
          blocks: [
            {
              type: 'choice',
              id: 'tip',
              label: 'Tip',
              by: 'patient',
              stage: 'before',
              options: [{ id: 'a', label: 'A' }],
            },
            {
              type: 'choice',
              id: 'acord',
              label: 'Acord',
              by: 'patient',
              stage: 'before',
              options: [
                { id: 'da', label: 'DA', allowsPublishing: true },
                { id: 'nu', label: 'NU' },
              ],
            },
          ],
        },
      ],
    });
    if (!parsed.ok) throw new Error(parsed.code);
    return parsed.value;
  };

  it('reads the image-use answer, or null without one', () => {
    expect(allowsPublishing(images(), { acord: 'da', tip: 'a' })).toBe(true);
    expect(allowsPublishing(images(), { acord: 'nu' })).toBe(false);
    expect(allowsPublishing(images(), { tip: 'a' })).toBeNull();
    expect(allowsPublishing(form(), { decizie: 'acord' })).toBeNull();
  });
});

describe('medical notes from forms', () => {
  const notesForm = (): ConsentTemplateBody => {
    const parsed = parseConsentTemplateBody({
      sections: [
        {
          id: 'istoric',
          title: 'Istoric',
          blocks: [
            {
              type: 'choice',
              id: 'sarcina',
              label: 'Sunteți însărcinată?',
              by: 'patient',
              stage: 'before',
              options: [
                { id: 'da', label: 'DA' },
                { id: 'nu', label: 'NU' },
              ],
            },
            {
              type: 'field',
              id: 'sarcina-detalii',
              label: 'Detalii',
              by: 'doctor',
              stage: 'before',
              required: true,
              toMedicalNotes: true,
              showIf: { block: 'sarcina', option: 'da' },
            },
            {
              type: 'field',
              id: 'detalii',
              label: 'Detalii și tratamente actuale. Alergii, medicamente',
              by: 'patient',
              stage: 'before',
              multiline: true,
              toMedicalNotes: true,
            },
            {
              type: 'field',
              id: 'altceva',
              label: 'Altceva',
              by: 'patient',
              stage: 'before',
            },
            {
              type: 'field',
              id: 'observatii',
              label: 'Observații',
              by: 'doctor',
              stage: 'after',
              toMedicalNotes: true,
            },
          ],
        },
      ],
    });
    if (!parsed.ok) throw new Error(parsed.code);
    return parsed.value;
  };

  it('shows details only while their option is picked', () => {
    const [, details, other] = notesForm().sections[0].blocks;
    expect(isShown(details, { sarcina: 'da' })).toBe(true);
    expect(isShown(details, { sarcina: 'nu' })).toBe(false);
    expect(isShown(details, {})).toBe(false);
    expect(isShown(other, {})).toBe(true);
    // Hidden details are never missing.
    expect(missingAnswers(notesForm(), { sarcina: 'nu' }, 'before')).toEqual(
      [],
    );
    expect(missingAnswers(notesForm(), { sarcina: 'da' }, 'before')).toEqual([
      'sarcina-detalii',
    ]);
  });

  it('takes the shown, marked, filled fields of one stage', () => {
    const answers = {
      sarcina: 'da',
      'sarcina-detalii': 'Luna a 3-a',
      detalii: '  Alergie la penicilină ',
      altceva: 'x',
    };
    expect(medicalNoteTexts(notesForm(), answers, 'before')).toEqual([
      'Luna a 3-a',
      'Alergie la penicilină',
    ]);
    // Details left from a "DA" later changed to "NU" do not count.
    expect(
      medicalNoteTexts(notesForm(), { ...answers, sarcina: 'nu' }, 'before'),
    ).toEqual(['Alergie la penicilină']);
    expect(medicalNoteTexts(notesForm(), answers, 'after')).toEqual([]);
    expect(
      medicalNoteTexts(notesForm(), { observatii: 'Fără incidente' }, 'after'),
    ).toEqual(['Fără incidente']);
    expect(medicalNoteTexts(notesForm(), { detalii: ' ' }, 'before')).toEqual(
      [],
    );
  });

  it('adds new texts on top under the date and keeps what was there', () => {
    const first = withFormNotes(null, '01.12.2026', ['Alergie la latex']);
    expect(first).toBe('01.12.2026\nAlergie la latex');
    const typed = `${first}\n\nNotă scrisă de medic`;
    expect(
      withFormNotes(typed, '27.12.2026', [
        'Alergie la latex',
        'Ușoară roșeață',
      ]),
    ).toBe(`27.12.2026\nUșoară roșeață\n\n${typed}`);
    // A word inside a longer line is still new.
    expect(withFormNotes(typed, '27.12.2026', ['latex'])).toBe(
      `27.12.2026\nlatex\n\n${typed}`,
    );
    expect(withFormNotes(typed, 'x', ['Alergie la latex'])).toBeNull();
    expect(withFormNotes('   ', 'x', [])).toBeNull();
  });
});

describe('parseCopyEmail', () => {
  it('takes an address, lower case, or nothing', () => {
    expect(parseCopyEmail({ email: ' Ana@Example.TEST ' })).toEqual({
      ok: true,
      value: 'ana@example.test',
    });
    expect(parseCopyEmail({ email: null })).toEqual({ ok: true, value: null });
    expect(parseCopyEmail({})).toEqual({ ok: true, value: null });
    expect(parseCopyEmail({ email: 'nu-e-adresa' })).toEqual({
      ok: false,
      code: 'invalid_email',
    });
    expect(parseCopyEmail({ email: 5 }).ok).toBe(false);
  });
});
