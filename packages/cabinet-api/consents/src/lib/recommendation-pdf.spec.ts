import {
  parseConsentTemplateBody,
  type ConsentDocument,
  type RecommendationField,
} from '@org/cabinet-models';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import {
  recommendationText,
  renderRecommendationPdf,
} from './recommendation-pdf';
import { readConsentFonts } from './pdf.service';

const fonts = readConsentFonts(join(__dirname, '../../fonts'));

// The smallest valid PNG (1×1, transparent).
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/** A fictional post sheet: name, zones, a detail shown only after "Da". */
function document(): ConsentDocument {
  const parsed = parseConsentTemplateBody({
    sections: [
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
            options: [
              { id: 'frunte', label: 'frunte' },
              { id: 'glabela', label: 'glabelă' },
              { id: 'altele', label: 'altele' },
            ],
          },
          {
            type: 'choice',
            id: 'incident',
            label: 'Incident',
            by: 'doctor',
            stage: 'after',
            options: [
              { id: 'nu', label: 'Nu' },
              { id: 'da', label: 'Da' },
            ],
          },
          {
            type: 'field',
            id: 'detalii',
            label: 'Detalii',
            by: 'doctor',
            stage: 'after',
            showIf: { block: 'incident', option: 'da' },
          },
          {
            type: 'signature',
            id: 'medic',
            label: 'Semnătura medicului',
            by: 'doctor',
            stage: 'after',
          },
        ],
      },
    ],
  });
  if (!parsed.ok) throw new Error(parsed.code);
  return {
    id: 'doc-1',
    code: 'P0001-02',
    templateName: 'Formular exemplu',
    status: 'completed',
    body: parsed.value,
    answers: {
      pacient: 'Exemplu Ioana',
      zone: ['frunte', 'glabela'],
      incident: 'nu',
      detalii: 'ascuns',
    },
    createdAt: '2026-12-26T08:00:00.000Z',
    signedAt: '2026-12-26T08:30:00.000Z',
    completedAt: '2026-12-26T22:30:00.000Z',
  } as unknown as ConsentDocument;
}

const line = (change: Partial<RecommendationField>): RecommendationField => ({
  block: null,
  value: null,
  x: 0,
  y: 0,
  width: 10,
  ...change,
});

describe('recommendationText', () => {
  const doc = document();

  it('reads document data and answers', () => {
    expect(recommendationText(line({ value: 'patient.name' }), doc)).toBe(
      'Exemplu Ioana',
    );
    // Bucharest's day: 22:30 UTC is already the 27th there.
    expect(recommendationText(line({ value: 'document.date' }), doc)).toBe(
      '27.12.2026',
    );
    expect(recommendationText(line({ value: 'document.code' }), doc)).toBe(
      'P0001-02',
    );
    expect(recommendationText(line({ block: 'zone' }), doc)).toBe(
      'frunte, glabelă',
    );
    expect(recommendationText(line({ block: 'incident' }), doc)).toBe('Nu');
  });

  it('marks a tick box only when its option is picked', () => {
    const tick = (block: string, option: string) =>
      recommendationText(line({ block, option }), doc);
    expect(tick('incident', 'nu')).toBe('X');
    expect(tick('incident', 'da')).toBe('');
    expect(tick('zone', 'glabela')).toBe('X');
    expect(tick('zone', 'altele')).toBe('');
  });

  it('leaves a line empty when there is nothing to show', () => {
    // Hidden while "Da" is not picked, even if text was left in it.
    expect(recommendationText(line({ block: 'detalii' }), doc)).toBe('');
    expect(recommendationText(line({ block: 'lipsa' }), doc)).toBe('');
    const bare = { ...doc, answers: {}, completedAt: null, signedAt: null };
    expect(recommendationText(line({ block: 'zone' }), bare)).toBe('');
    expect(recommendationText(line({ block: 'pacient' }), bare)).toBe('');
    expect(recommendationText(line({ value: 'document.date' }), bare)).toBe(
      '26.12.2026',
    );
    const noName = {
      ...doc,
      body: {
        sections: doc.body.sections.map((s) => ({
          ...s,
          blocks: s.blocks.filter((b) => b.id !== 'pacient'),
        })),
      },
    };
    expect(recommendationText(line({ value: 'patient.name' }), noName)).toBe(
      '',
    );
  });
});

describe('renderRecommendationPdf', () => {
  const layout = {
    width: 100,
    height: 150,
    fields: [
      line({ value: 'patient.name', x: 10, y: 120, width: 60 }),
      // Too long for its line: smaller, then cut.
      line({ block: 'zone', x: 10, y: 130, width: 6 }),
      line({ block: 'detalii', x: 10, y: 140, width: 60 }),
    ],
    signature: { block: 'medic', x: 70, y: 110, width: 25, height: 20 },
  };

  it('puts the picture on one page, as wide as A4', async () => {
    const bytes = await renderRecommendationPdf(
      {
        document: document(),
        layout,
        image: {
          contentType: 'image/png',
          data: new Uint8Array(Buffer.from(PNG, 'base64')),
        },
        signatures: new Map([['medic', `data:image/png;base64,${PNG}`]]),
      },
      fonts,
    );
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    // A square picture: a square page.
    expect(pdf.getPage(0).getSize()).toEqual({ width: 595.28, height: 595.28 });
    expect(pdf.getTitle()).toBe(
      'Formular exemplu – recomandări după procedură',
    );
    expect(pdf.getCreationDate()?.toISOString()).toBe(
      '2026-12-26T22:30:00.000Z',
    );
  });

  it('still makes the page when the signature is missing or unreadable', async () => {
    const input = {
      document: document(),
      layout,
      image: {
        contentType: 'image/png' as const,
        data: new Uint8Array(Buffer.from(PNG, 'base64')),
      },
    };
    for (const signatures of [
      new Map<string, string>(),
      new Map([['medic', 'data:image/png;base64,AAAA']]),
    ]) {
      const bytes = await renderRecommendationPdf(
        { ...input, signatures },
        fonts,
      );
      expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe('%PDF-');
    }
    const unsigned = await renderRecommendationPdf(
      {
        ...input,
        document: { ...document(), completedAt: null },
        layout: { ...layout, signature: null },
        signatures: new Map(),
      },
      fonts,
    );
    expect(
      (await PDFDocument.load(unsigned)).getCreationDate()?.toISOString(),
    ).toBe('2026-12-26T08:30:00.000Z');
  });
});
