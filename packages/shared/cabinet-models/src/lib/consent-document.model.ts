import type {
  ConsentActor,
  ConsentBlock,
  ConsentStage,
  ConsentTemplateBody,
} from './consent-template.model.js';
import { isEmail } from './patient.model.js';
import { asRecord, fail, ok, optionalText, type Parsed } from './validation.js';

/**
 * draft: being filled before the procedure; signed: consent given, the
 * post-procedure sheet follows; refused: the patient refused (final);
 * completed: the post-procedure sheet is signed too (final).
 */
export type ConsentStatus = 'draft' | 'signed' | 'refused' | 'completed';

/** Answers by block id: text for fields, an option id for choices, ids for multi. */
export type ConsentAnswers = Record<string, string | string[]>;

export interface ConsentSignatureInfo {
  blockId: string;
  role: ConsentActor;
  signedAt: string;
}

/** A form being filled or signed for one patient, as the tablet shows it. */
export interface ConsentDocument {
  id: string;
  /** The form's file code, e.g. "P0042-03" (see recordCode). */
  code: string;
  patientId: string;
  templateId: string;
  templateName: string;
  version: number;
  sha256: string;
  status: ConsentStatus;
  body: ConsentTemplateBody;
  answers: ConsentAnswers;
  signatures: ConsentSignatureInfo[];
  createdAt: string;
  signedAt: string | null;
  completedAt: string | null;
  /** Where the patient asked for the signed copy; null: no copy wanted. */
  copyEmail: string | null;
  /** When the copy went out; it goes once, when the form is final. */
  copySentAt: string | null;
}

/** Checks `{ email }` for the copy: an address, or null for no copy. */
export function parseCopyEmail(input: unknown): Parsed<string | null> {
  const email = optionalText(asRecord(input)['email'], 200);
  if (email === undefined || (email !== null && !isEmail(email)))
    return fail('invalid_email');
  return ok(email?.toLowerCase() ?? null);
}

/** What a patient's record lists. */
export type ConsentDocumentSummary = Pick<
  ConsentDocument,
  | 'id'
  | 'code'
  | 'templateName'
  | 'version'
  | 'status'
  | 'createdAt'
  | 'signedAt'
  | 'completedAt'
> & {
  /** Completed, and its form has a recommendations sheet to show. */
  hasRecommendations: boolean;
};

/** Patient data a form may start with (see ConsentPrefill). */
export interface ConsentPrefillData {
  name: string;
  birthDate: string | null;
  address: string | null;
  /** Today, as printed (e.g. "27.12.2026"). */
  today: string;
  /** The form's file code (see recordCode). */
  code: string;
}

/**
 * A form's file code: the patient's number, then which of the patient's
 * forms it is, e.g. patient 42, third form → "P0042-03". Numbers longer
 * than the padding are printed whole.
 */
export function recordCode(patientNumber: number, sequence: number): string {
  return `${patientCode(patientNumber)}-${String(sequence).padStart(2, '0')}`;
}

/** The patient's part of every code, e.g. 42 → "P0042". */
export function patientCode(patientNumber: number): string {
  return `P${String(patientNumber).padStart(4, '0')}`;
}

/** Whether a field holds the form's code, which nobody may change. */
export function isCodeField(block: ConsentBlock): boolean {
  return block.type === 'field' && block.prefill === 'document.code';
}

const MAX_FIELD = 4000;

type Answerable = Extract<ConsentBlock, { type: 'choice' | 'multi' | 'field' }>;
type SignatureBlock = Extract<ConsentBlock, { type: 'signature' }>;

function blocks(body: ConsentTemplateBody): ConsentBlock[] {
  return body.sections.flatMap((section) => section.blocks);
}

export function answerableBlocks(body: ConsentTemplateBody): Answerable[] {
  return blocks(body).filter(
    (b): b is Answerable =>
      b.type === 'choice' || b.type === 'multi' || b.type === 'field',
  );
}

export function signatureBlocks(body: ConsentTemplateBody): SignatureBlock[] {
  return blocks(body).filter(
    (b): b is SignatureBlock => b.type === 'signature',
  );
}

/** "1990-02-28" → "28.02.1990"; anything else as it is. */
function printedDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value;
}

/** The answers a new form starts with: prefilled fields and default texts. */
export function prefillAnswers(
  body: ConsentTemplateBody,
  data: ConsentPrefillData,
): ConsentAnswers {
  const answers: ConsentAnswers = {};
  for (const block of answerableBlocks(body)) {
    if (block.type !== 'field') continue;
    const value =
      block.prefill === 'patient.name'
        ? data.name
        : block.prefill === 'patient.birthDate'
          ? data.birthDate && printedDate(data.birthDate)
          : block.prefill === 'patient.address'
            ? data.address
            : block.prefill === 'today'
              ? data.today
              : block.prefill === 'document.code'
                ? data.code
                : block.defaultValue;
    if (value) answers[block.id] = value;
  }
  return answers;
}

/**
 * Checks answers sent for one stage: every key is a block of that stage
 * that takes an answer (never the form's code), and every value fits its
 * block. An empty string
 * or list clears an answer.
 */
export function parseConsentAnswers(
  body: ConsentTemplateBody,
  stage: ConsentStage,
  input: unknown,
): Parsed<ConsentAnswers> {
  const sent = asRecord(input);
  const byId = new Map(
    answerableBlocks(body)
      .filter((b) => b.stage === stage)
      .map((b) => [b.id, b]),
  );
  const answers: ConsentAnswers = {};
  for (const [id, value] of Object.entries(sent)) {
    const block = byId.get(id);
    if (!block || isCodeField(block)) return fail('invalid_answers');
    const options =
      block.type === 'field' ? [] : block.options.map((o) => o.id);
    if (block.type === 'multi') {
      if (
        !Array.isArray(value) ||
        value.some((v) => typeof v !== 'string' || !options.includes(v)) ||
        new Set(value).size !== value.length
      )
        return fail('invalid_answers');
      answers[id] = value as string[];
    } else if (typeof value !== 'string') {
      return fail('invalid_answers');
    } else if (block.type === 'choice') {
      if (value !== '' && !options.includes(value))
        return fail('invalid_answers');
      answers[id] = value;
    } else {
      if (value.length > MAX_FIELD) return fail('invalid_answers');
      answers[id] = value.trim();
    }
  }
  return ok(answers);
}

/** Whether a block is on show: a field with showIf only while its option is picked. */
export function isShown(block: ConsentBlock, answers: ConsentAnswers): boolean {
  if (block.type !== 'field' || !block.showIf) return true;
  const value = answers[block.showIf.block];
  return value === block.showIf.option;
}

function answered(value: string | string[] | undefined): boolean {
  return Array.isArray(value) ? value.length > 0 : Boolean(value);
}

/** Required blocks of a stage still without an answer, by who fills them. */
export function missingAnswers(
  body: ConsentTemplateBody,
  answers: ConsentAnswers,
  stage: ConsentStage,
  by: ConsentActor | null = null,
): string[] {
  return answerableBlocks(body)
    .filter(
      (b) =>
        b.stage === stage &&
        (by === null || b.by === by) &&
        b.type !== 'multi' &&
        b.required &&
        isShown(b, answers) &&
        !answered(answers[b.id]),
    )
    .map((b) => b.id);
}

/**
 * The patient's answer to the image-use question: true when it picked an
 * option that allows publishing, false for another option, null when the
 * form has no such question or it is still unanswered.
 */
export function allowsPublishing(
  body: ConsentTemplateBody,
  answers: ConsentAnswers,
): boolean | null {
  for (const b of answerableBlocks(body)) {
    if (b.type !== 'choice' || !b.options.some((o) => o.allowsPublishing))
      continue;
    const picked = b.options.find((o) => o.id === answers[b.id]);
    if (picked) return picked.allowsPublishing;
  }
  return null;
}

/** Where the record shows whether images may be published. */
export interface ImageConsent {
  allowed: boolean;
  /** The signed form the answer comes from. */
  documentId: string;
  templateName: string;
  signedAt: string;
}

/** The texts of one stage's shown, filled fields marked toMedicalNotes, in form order. */
export function medicalNoteTexts(
  body: ConsentTemplateBody,
  answers: ConsentAnswers,
  stage: ConsentStage,
): string[] {
  return answerableBlocks(body).flatMap((b) => {
    if (
      b.type !== 'field' ||
      !b.toMedicalNotes ||
      b.stage !== stage ||
      !isShown(b, answers)
    )
      return [];
    const value = answers[b.id];
    const text = typeof value === 'string' ? value.trim() : '';
    return text ? [text] : [];
  });
}

/**
 * The medical notes with a signed form's texts added at the top, under
 * the date, so the newest is read first. Nothing already in the notes is
 * changed or removed; a text whose every line the notes already hold
 * (the same answer on an earlier form) is not added again. null when
 * nothing is new.
 */
export function withFormNotes(
  notes: string | null,
  date: string,
  texts: string[],
): string | null {
  const current = notes?.trim() ?? '';
  const known = new Set(current.split('\n').map((line) => line.trim()));
  const fresh = texts.filter((text) =>
    text.split('\n').some((line) => line.trim() && !known.has(line.trim())),
  );
  if (fresh.length === 0) return null;
  const added = [date, ...fresh].join('\n');
  return current ? `${added}\n\n${current}` : added;
}

/** Whether an answer picked an option that refuses the procedure. */
export function isRefused(
  body: ConsentTemplateBody,
  answers: ConsentAnswers,
): boolean {
  return answerableBlocks(body).some(
    (b) =>
      b.type === 'choice' &&
      b.options.some((o) => o.refuses && answers[b.id] === o.id),
  );
}
