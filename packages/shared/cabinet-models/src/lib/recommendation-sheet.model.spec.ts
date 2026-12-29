import { parseConsentTemplateBody } from './consent-template.model.js';
import {
  isRecommendationImageType,
  parseRecommendationLayout,
} from './recommendation-sheet.model.js';

/** A fictional form: a name, a product, zones, a doctor's signature. */
const sections = [
  {
    id: 'post',
    title: 'Fișa post procedură',
    blocks: [
      {
        type: 'field',
        id: 'pacient',
        label: 'Pacient',
        by: 'doctor',
        stage: 'after',
        prefill: 'patient.name',
      },
      {
        type: 'multi',
        id: 'zone',
        label: 'Zone',
        by: 'doctor',
        stage: 'after',
        options: [{ id: 'frunte', label: 'frunte' }],
      },
      { type: 'text', id: 'nota', title: null, text: 'Text.' },
      {
        type: 'signature',
        id: 'semnatura-medic',
        label: 'Semnătura medicului',
        by: 'doctor',
        stage: 'after',
      },
    ],
  },
];

const layout = {
  width: 1000,
  height: 1500,
  fields: [
    { value: 'patient.name', x: 200, y: 1260, width: 440 },
    { block: 'zone', x: 150, y: 1280, width: 500 },
  ],
  signature: {
    block: 'semnatura-medic',
    x: 700,
    y: 1240,
    width: 280,
    height: 90,
  },
};

function parseWith(change: Record<string, unknown>) {
  const parsed = parseConsentTemplateBody({
    sections,
    recommendations: { ...layout, ...change },
  });
  return parsed.ok ? parsed.value.recommendations : parsed.code;
}

describe('recommendations layout', () => {
  it('is read with the form and keeps its positions', () => {
    expect(parseWith({})).toEqual({
      width: 1000,
      height: 1500,
      fields: [
        { block: null, value: 'patient.name', x: 200, y: 1260, width: 440 },
        { block: 'zone', value: null, x: 150, y: 1280, width: 500 },
      ],
      signature: layout.signature,
    });
    expect(parseWith({ signature: null, fields: [] })).toMatchObject({
      fields: [],
      signature: null,
    });
  });

  it('reads tick boxes for the options of a choice or multi', () => {
    const fields = [{ block: 'zone', option: 'frunte', x: 1, y: 1, width: 10 }];
    expect(parseWith({ fields })).toMatchObject({
      fields: [{ block: 'zone', value: null, option: 'frunte' }],
    });
  });

  it('leaves a form without one as it was', () => {
    const parsed = parseConsentTemplateBody({ sections });
    expect(parsed.ok && 'recommendations' in parsed.value).toBe(false);
    const nulled = parseConsentTemplateBody({
      sections,
      recommendations: null,
    });
    expect(nulled.ok && 'recommendations' in nulled.value).toBe(false);
  });

  it.each([
    ['no size', { width: 0 }],
    ['a size too big', { height: 30000 }],
    ['fields not a list', { fields: {} }],
    ['too many fields', { fields: Array(21).fill(layout.fields[0]) }],
    [
      'both block and value',
      { fields: [{ ...layout.fields[1], value: 'document.code' }] },
    ],
    ['neither block nor value', { fields: [{ x: 1, y: 1, width: 10 }] }],
    [
      'an unknown value',
      { fields: [{ value: 'patient.phone', x: 1, y: 1, width: 10 }] },
    ],
    [
      'a block that takes no answer',
      { fields: [{ block: 'nota', x: 1, y: 1, width: 10 }] },
    ],
    [
      'a tick box for an unknown option',
      { fields: [{ block: 'zone', option: 'gat', x: 1, y: 1, width: 10 }] },
    ],
    [
      'a tick box on a text field',
      { fields: [{ block: 'pacient', option: 'x', x: 1, y: 1, width: 10 }] },
    ],
    [
      'a tick box without a block',
      {
        fields: [{ value: 'patient.name', option: 'x', x: 1, y: 1, width: 10 }],
      },
    ],
    ['an unknown block', { fields: [{ block: 'lot', x: 1, y: 1, width: 10 }] }],
    [
      'a line past the right edge',
      { fields: [{ value: 'document.date', x: 900, y: 1, width: 200 }] },
    ],
    [
      'a line below the picture',
      { fields: [{ value: 'document.date', x: 1, y: 1600, width: 10 }] },
    ],
    [
      'a position that is not a number',
      { fields: [{ value: 'document.date', x: '1', y: 1, width: 10 }] },
    ],
    [
      'a signature on a field',
      { signature: { ...layout.signature, block: 'pacient' } },
    ],
    [
      'a signature past the bottom',
      { signature: { ...layout.signature, y: 1450 } },
    ],
  ])('refuses %s', (_, change) => {
    expect(parseWith(change)).toBe('invalid_recommendations');
  });

  it('is refused when not an object', () => {
    expect(parseRecommendationLayout('x', []).ok).toBe(false);
  });
});

describe('isRecommendationImageType', () => {
  it('takes JPEG and PNG only', () => {
    expect(isRecommendationImageType('image/jpeg')).toBe(true);
    expect(isRecommendationImageType('image/png')).toBe(true);
    expect(isRecommendationImageType('image/webp')).toBe(false);
    expect(isRecommendationImageType(undefined)).toBe(false);
  });
});
