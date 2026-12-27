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
  | 'templateName'
  | 'version'
  | 'status'
  | 'createdAt'
  | 'signedAt'
  | 'completedAt'
>;

/** Patient data a form may start with (see ConsentPrefill). */
export interface ConsentPrefillData {
  name: string;
  birthDate: string | null;
  address: string | null;
  /** Today, as printed (e.g. "27.12.2026"). */
  today: string;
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
              : block.defaultValue;
    if (value) answers[block.id] = value;
  }
  return answers;
}

/**
 * Checks answers sent for one stage: every key is a block of that stage
 * that takes an answer, and every value fits its block. An empty string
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
    if (!block) return fail('invalid_answers');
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

/** A filled field the form copies into the patient's medical notes. */
export interface MedicalNoteEntry {
  /** The label's first sentence, e.g. "Detalii și tratamente actuale". */
  label: string;
  text: string;
}

/** "Detalii și tratamente actuale. Alergii, …" → "Detalii și tratamente actuale". */
function shortLabel(label: string): string {
  const [first] = label.split(/[.:]\s/);
  return first.replace(/[.:\s]+$/, '');
}

/** The filled fields of one stage marked toMedicalNotes, in form order. */
export function medicalNoteEntries(
  body: ConsentTemplateBody,
  answers: ConsentAnswers,
  stage: ConsentStage,
): MedicalNoteEntry[] {
  return answerableBlocks(body).flatMap((b) => {
    if (b.type !== 'field' || !b.toMedicalNotes || b.stage !== stage) return [];
    const value = answers[b.id];
    const text = typeof value === 'string' ? value.trim() : '';
    return text ? [{ label: shortLabel(b.label), text }] : [];
  });
}

/**
 * The medical notes with a signed form's entries added at the top, under
 * a heading that names the form and the date, so the newest is read
 * first. Nothing already in the notes is changed or removed; an entry the
 * notes already hold word for word (the same answer on an earlier form)
 * is not added again. null when nothing is new.
 */
export function withFormNotes(
  notes: string | null,
  heading: string,
  entries: MedicalNoteEntry[],
): string | null {
  const current = notes?.trim() ?? '';
  const lines = entries
    .map((e) => `${e.label}: ${e.text}`)
    .filter((line) => !current.includes(line));
  if (lines.length === 0) return null;
  const added = [heading, ...lines].join('\n');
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
