import {
  parseConsentTemplateBody,
  parseConsentTemplateInput,
} from './consent-template.model.js';

const yesNo = [
  { id: 'da', label: 'DA' },
  { id: 'nu', label: 'NU' },
];

/** A fictional form with one block of each kind. */
const sampleBody = {
  sections: [
    {
      id: 'consimtamant',
      title: 'Consimțământ informat',
      blocks: [
        { type: 'provider', id: 'furnizor' },
        { type: 'text', id: 'riscuri', title: 'Riscuri', text: 'Text.' },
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
          type: 'choice',
          id: 'decizie',
          label: 'Decizia pacientului',
          by: 'patient',
          stage: 'before',
          options: [yesNo[0], { ...yesNo[1], refuses: true }],
          required: true,
        },
        {
          type: 'signature',
          id: 'semnatura-pacient',
          label: 'Semnătura pacientului',
          by: 'patient',
          stage: 'before',
        },
      ],
    },
    {
      id: 'post',
      title: 'Fișa post procedură',
      intro: 'Se completează după procedură.',
      blocks: [
        {
          type: 'multi',
          id: 'zone',
          label: 'Zone tratate',
          by: 'doctor',
          stage: 'after',
          options: yesNo,
        },
        {
          type: 'field',
          id: 'lot',
          label: 'Lot',
          by: 'doctor',
          stage: 'after',
          multiline: true,
          defaultValue: 'Distribuitor Exemplu',
          toMedicalNotes: true,
          showIf: { block: 'decizie', option: 'da' },
        },
      ],
    },
  ],
};

describe('parseConsentTemplateBody', () => {
  it('reads every kind of block with its defaults', () => {
    const parsed = parseConsentTemplateBody(sampleBody);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const [first, second] = parsed.value.sections;
    expect(first.intro).toBeNull();
    expect(first.blocks.map((b) => b.type)).toEqual([
      'provider',
      'text',
      'field',
      'choice',
      'signature',
    ]);
    expect(first.blocks[2]).toMatchObject({
      prefill: 'patient.name',
      required: true,
      multiline: false,
      defaultValue: null,
      toMedicalNotes: false,
      showIf: null,
    });
    expect(first.blocks[3]).toMatchObject({
      options: [
        { id: 'da', refuses: false, allowsPublishing: false },
        { id: 'nu', refuses: true, allowsPublishing: false },
      ],
    });
    expect(second.blocks[1]).toMatchObject({
      prefill: null,
      required: false,
      multiline: true,
      defaultValue: 'Distribuitor Exemplu',
      toMedicalNotes: true,
      showIf: { block: 'decizie', option: 'da' },
    });
  });

  it('refuses a form that is not well formed', () => {
    const section = sampleBody.sections[0];
    const withBlock = (b: object) => ({
      sections: [{ ...section, blocks: [b] }],
    });
    const refused = [
      null,
      { sections: [] },
      { sections: [{ ...section, id: 'Cu Spații' }] },
      { sections: [section, section] },
      { sections: [{ ...section, title: '' }] },
      withBlock({ type: 'video', id: 'x' }),
      withBlock({ type: 'text', id: 'x', text: '' }),
      withBlock({ type: 'text', id: 'x', text: 'a', title: 5 }),
      withBlock({
        type: 'field',
        id: 'x',
        label: 'L',
        by: 'nurse',
        stage: 'before',
      }),
      withBlock({
        type: 'field',
        id: 'x',
        label: 'L',
        by: 'patient',
        stage: 'before',
        prefill: 'patient.cnp',
      }),
      withBlock({
        type: 'choice',
        id: 'x',
        label: 'L',
        by: 'patient',
        stage: 'before',
        options: [],
      }),
      // A condition must name a choice of the form and one of its options.
      ...[
        { block: 'decizie', option: 'poate' },
        { block: 'pacient', option: 'da' },
        { block: 'decizie' },
      ].map((showIf) => ({
        sections: [
          {
            ...section,
            blocks: [
              ...section.blocks,
              {
                type: 'field',
                id: 'x',
                label: 'L',
                by: 'doctor',
                stage: 'before',
                showIf,
              },
            ],
          },
        ],
      })),
      withBlock({
        type: 'multi',
        id: 'x',
        label: 'L',
        by: 'patient',
        stage: 'after',
        options: [yesNo[0], yesNo[0]],
      }),
    ];
    for (const input of refused)
      expect(parseConsentTemplateBody(input)).toEqual({
        ok: false,
        code: 'invalid_template_body',
      });
  });
});

describe('parseConsentTemplateInput', () => {
  it('needs a key, a name and a valid body', () => {
    const valid = {
      key: 'formular-test',
      name: ' Formular ',
      body: sampleBody,
    };
    expect(parseConsentTemplateInput(valid)).toMatchObject({
      ok: true,
      value: { key: 'formular-test', name: 'Formular' },
    });
    expect(parseConsentTemplateInput({ ...valid, key: 'X' })).toEqual({
      ok: false,
      code: 'invalid_template_key',
    });
    expect(parseConsentTemplateInput({ ...valid, name: ' ' })).toEqual({
      ok: false,
      code: 'invalid_template_name',
    });
    expect(parseConsentTemplateInput({ ...valid, body: {} })).toEqual({
      ok: false,
      code: 'invalid_template_body',
    });
  });
});
