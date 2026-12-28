import {
  EMPTY_PRACTICE_PROFILE,
  parseConsentTemplateBody,
  type ConsentDocument,
} from '@org/cabinet-models';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { renderConsentPdf } from './consent-pdf';
import { readConsentFonts } from './pdf.service';

const fonts = readConsentFonts(join(__dirname, '../../fonts'));

// The smallest valid PNG (1×1, transparent).
const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

function body() {
  const parsed = parseConsentTemplateBody({
    sections: [
      {
        id: 'consimtamant',
        title: 'Toxină botulinică — consimțământ',
        intro: 'Consimțământ informat pentru procedură',
        blocks: [
          { type: 'provider', id: 'furnizor' },
          {
            type: 'text',
            id: 'riscuri',
            title: 'Riscuri posibile',
            text: 'Pot apărea durere, roșeață, umflare. '.repeat(100),
          },
          {
            type: 'text',
            id: 'riscuri-2',
            title: null,
            text: 'Pot apărea echimoze, asimetrii temporare. '.repeat(90),
          },
          {
            type: 'field',
            id: 'pacient',
            label: 'Pacient',
            by: 'patient',
            stage: 'before',
          },
          {
            type: 'field',
            id: 'plan',
            label: 'Plan',
            by: 'doctor',
            stage: 'before',
          },
          {
            type: 'choice',
            id: 'decizie',
            label: 'Bifați una:',
            by: 'patient',
            stage: 'before',
            options: [
              { id: 'acord', label: 'ÎMI EXPRIM ACORDUL' },
              { id: 'refuz', label: 'REFUZ procedura.', refuses: true },
            ],
          },
          {
            type: 'signature',
            id: 'semn',
            label: 'Semnătura pacientului',
            by: 'patient',
            stage: 'before',
          },
          {
            type: 'signature',
            id: 'semn-medic',
            label: 'Semnătura medicului',
            by: 'doctor',
            stage: 'before',
          },
        ],
      },
      {
        id: 'post',
        title: 'Fișa post procedură',
        blocks: [
          {
            type: 'multi',
            id: 'zone',
            label: 'Zone tratate:',
            by: 'doctor',
            stage: 'after',
            options: [
              { id: 'glabela', label: 'glabelă' },
              { id: 'frunte', label: 'frunte' },
            ],
          },
        ],
      },
    ],
  });
  if (!parsed.ok) throw new Error(parsed.code);
  return parsed.value;
}

function document(overrides: Partial<ConsentDocument>): ConsentDocument {
  return {
    id: '00000000-0000-4000-8000-0000000000aa',
    code: 'P0001-01',
    patientId: '00000000-0000-4000-8000-0000000000bb',
    templateId: '00000000-0000-4000-8000-0000000000cc',
    templateName: 'Toxină botulinică',
    version: 2,
    sha256: 'a'.repeat(64),
    status: 'completed',
    body: body(),
    answers: { pacient: 'Popescu Ioana', decizie: 'acord', zone: ['frunte'] },
    signatures: [
      { blockId: 'semn', role: 'patient', signedAt: '2026-12-27T10:00:00Z' },
    ],
    createdAt: '2026-12-27T09:50:00Z',
    signedAt: '2026-12-27T10:05:00Z',
    completedAt: '2026-12-27T11:00:00Z',
    copyEmail: null,
    copySentAt: null,
    ...overrides,
  };
}

async function pages(bytes: Uint8Array): Promise<number> {
  return (await PDFDocument.load(bytes)).getPageCount();
}

const practice = {
  ...EMPTY_PRACTICE_PROFILE,
  legalName: 'Cabinet Exemplu S.R.L.',
  taxId: '12345678',
  doctorName: 'Dr. Maria Exemplu',
  doctorTitle: 'medic specialist',
};

describe('renderConsentPdf', () => {
  it('prints the consent forms with their signatures and a verification page', async () => {
    const bytes = await renderConsentPdf(
      {
        document: document({}),
        practice,
        signatures: new Map([['semn', PNG]]),
        part: 'consent',
      },
      fonts,
    );
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe('%PDF-');
    // Long risks spill over: consent (2 pages), then verification.
    expect(await pages(bytes)).toBe(3);
    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getTitle()).toBe('Toxină botulinică');
    expect(loaded.getCreationDate()?.toISOString()).toBe(
      '2026-12-27T10:05:00.000Z',
    );
  });

  it('prints the post-procedure sheet as its own file', async () => {
    const bytes = await renderConsentPdf(
      {
        document: document({}),
        practice: EMPTY_PRACTICE_PROFILE,
        signatures: new Map(),
        part: 'post',
      },
      fonts,
    );
    // The post sheet, then verification.
    expect(await pages(bytes)).toBe(2);
    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getTitle()).toBe('Toxină botulinică – fișa post procedură');
    expect(loaded.getCreationDate()?.toISOString()).toBe(
      '2026-12-27T11:00:00.000Z',
    );
  });

  it('notes a refusal, and dates an unsigned copy from its start', async () => {
    const refused = await renderConsentPdf(
      {
        document: document({
          status: 'refused',
          answers: { decizie: 'refuz' },
          completedAt: null,
        }),
        practice: { ...EMPTY_PRACTICE_PROFILE, doctorName: 'Dr. Exemplu' },
        signatures: new Map(),
        part: 'consent',
      },
      fonts,
    );
    expect(await pages(refused)).toBe(3);
    const draft = await renderConsentPdf(
      {
        document: document({
          status: 'signed',
          signedAt: null,
          completedAt: null,
          signatures: [],
        }),
        practice: EMPTY_PRACTICE_PROFILE,
        signatures: new Map(),
        part: 'post',
      },
      fonts,
    );
    const loaded = await PDFDocument.load(draft);
    expect(loaded.getCreationDate()?.toISOString()).toBe(
      '2026-12-27T09:50:00.000Z',
    );
  });
});
