import {
  parseRecommendationLayout,
  type RecommendationLayout,
} from './recommendation-sheet.model.js';
import {
  asRecord,
  fail,
  ok,
  optionalText,
  requiredText,
  type Parsed,
} from './validation.js';

/** Who fills a block in: the patient on the tablet, or the doctor. */
export type ConsentActor = 'patient' | 'doctor';

/** Before the procedure (consent) or after it (post-procedure sheet). */
export type ConsentStage = 'before' | 'after';

/**
 * Data copied into a field when the form starts. `document.code` is the
 * form's own code (e.g. "P0042-03"): set by the server, never editable.
 */
export type ConsentPrefill =
  | 'patient.name'
  | 'patient.birthDate'
  | 'patient.address'
  | 'today'
  | 'document.code';

export interface ConsentOption {
  id: string;
  label: string;
  /** Picking it refuses the procedure: no post-procedure sheet follows. */
  refuses: boolean;
  /**
   * Picking it lets the practice publish the patient's images (e.g. on
   * Instagram). A choice with such an option is the image-use question;
   * any other option of it means no.
   */
  allowsPublishing: boolean;
}

/** A choice block and one of its options. */
export interface ConsentCondition {
  block: string;
  option: string;
}

interface Filled {
  id: string;
  label: string;
  by: ConsentActor;
  stage: ConsentStage;
}

/**
 * The pieces a form is made of. Texts are the practice's own words; the
 * company and doctor come from Settings through the `provider` block.
 */
export type ConsentBlock =
  | { type: 'text'; id: string; title: string | null; text: string }
  | { type: 'provider'; id: string }
  | (Filled & {
      type: 'choice';
      options: ConsentOption[];
      required: boolean;
    })
  | (Filled & { type: 'multi'; options: ConsentOption[] })
  | (Filled & {
      type: 'field';
      multiline: boolean;
      required: boolean;
      prefill: ConsentPrefill | null;
      /** Text the field starts with, e.g. the usual distributor. */
      defaultValue: string | null;
      /**
       * Copied into the patient's medical notes once its stage is signed
       * (e.g. allergies and treatments, the doctor's observations).
       */
      toMedicalNotes: boolean;
      /**
       * Shown (and printed) only while this option of a choice is picked,
       * e.g. the doctor's details under a question answered "DA".
       */
      showIf: ConsentCondition | null;
    })
  | (Filled & { type: 'signature' });

export interface ConsentSection {
  id: string;
  title: string;
  /** A line under the title, e.g. "Se completează după procedură". */
  intro: string | null;
  blocks: ConsentBlock[];
}

/** One version of a form's content, as stored and as the tablet shows it. */
export interface ConsentTemplateBody {
  sections: ConsentSection[];
  /**
   * Where the details go on the practice's recommendations sheet, sent
   * with the signed forms. Left out (not null) when the form has none, so
   * forms without one keep their hash.
   */
  recommendations?: RecommendationLayout;
}

/** A form as the import accepts it. */
export interface ConsentTemplateInput {
  /** Stable name across versions, e.g. "toxina-botulinica". */
  key: string;
  /** What the doctor picks from, e.g. "Toxină botulinică". */
  name: string;
  body: ConsentTemplateBody;
}

/** A form with its latest version, as lists show it. */
export interface ConsentTemplate {
  id: string;
  key: string;
  name: string;
  active: boolean;
  version: number;
  versionId: string;
  /** SHA-256 (hex) of the version's body, printed on every signed copy. */
  sha256: string;
  publishedAt: string;
}

export interface ConsentTemplateDetail extends ConsentTemplate {
  body: ConsentTemplateBody;
}

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const KEY = /^[a-z0-9][a-z0-9-]{1,59}$/;
const PREFILLS: ConsentPrefill[] = [
  'patient.name',
  'patient.birthDate',
  'patient.address',
  'today',
  'document.code',
];
const LIMITS = { sections: 12, blocks: 60, options: 12, text: 4000 };

class Invalid extends Error {}

function check<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Invalid();
  return value;
}

/** Optional text: null is fine, undefined means invalid. */
function maybe(value: string | null | undefined): string | null {
  if (value === undefined) throw new Invalid();
  return value;
}

function id(value: unknown, seen: Set<string>): string {
  if (typeof value !== 'string' || !ID.test(value) || seen.has(value))
    throw new Invalid();
  seen.add(value);
  return value;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  return check(allowed.find((item) => item === value));
}

function list(value: unknown, max: number): unknown[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > max)
    throw new Invalid();
  return value;
}

function options(value: unknown): ConsentOption[] {
  const seen = new Set<string>();
  return list(value, LIMITS.options).map((raw) => {
    const option = asRecord(raw);
    return {
      id: id(option['id'], seen),
      label: check(requiredText(option['label'], 200)),
      refuses: option['refuses'] === true,
      allowsPublishing: option['allowsPublishing'] === true,
    };
  });
}

function condition(value: unknown): ConsentCondition | null {
  if (value === undefined || value === null) return null;
  const input = asRecord(value);
  const block = input['block'];
  const option = input['option'];
  if (typeof block !== 'string' || typeof option !== 'string')
    throw new Invalid();
  return { block, option };
}

/** Every condition names a choice of the form and one of its options. */
function checkConditions(sections: ConsentSection[]) {
  const all = sections.flatMap((s) => s.blocks);
  for (const b of all) {
    if (b.type !== 'field' || !b.showIf) continue;
    const { block: target, option } = b.showIf;
    const choice = all.find((c) => c.id === target);
    if (
      choice?.type !== 'choice' ||
      !choice.options.some((o) => o.id === option)
    )
      throw new Invalid();
  }
}

function block(raw: unknown, seen: Set<string>): ConsentBlock {
  const input = asRecord(raw);
  const type = input['type'];
  const blockId = id(input['id'], seen);
  if (type === 'text')
    return {
      type,
      id: blockId,
      title: maybe(optionalText(input['title'], 200)),
      text: check(requiredText(input['text'], LIMITS.text)),
    };
  if (type === 'provider') return { type, id: blockId };
  const filled: Filled = {
    id: blockId,
    label: check(requiredText(input['label'], 1000)),
    by: oneOf(input['by'], ['patient', 'doctor'] as const),
    stage: oneOf(input['stage'], ['before', 'after'] as const),
  };
  if (type === 'choice')
    return {
      type,
      ...filled,
      options: options(input['options']),
      required: input['required'] === true,
    };
  if (type === 'multi')
    return { type, ...filled, options: options(input['options']) };
  if (type === 'field')
    return {
      type,
      ...filled,
      multiline: input['multiline'] === true,
      required: input['required'] === true,
      prefill:
        input['prefill'] === undefined || input['prefill'] === null
          ? null
          : oneOf(input['prefill'], PREFILLS),
      defaultValue: maybe(optionalText(input['defaultValue'], 300)),
      toMedicalNotes: input['toMedicalNotes'] === true,
      showIf: condition(input['showIf']),
    };
  if (type === 'signature') return { type, ...filled };
  throw new Invalid();
}

/** Checks a form's content; block and section ids are unique in the form. */
export function parseConsentTemplateBody(
  input: unknown,
): Parsed<ConsentTemplateBody> {
  try {
    const seen = new Set<string>();
    const sections = list(asRecord(input)['sections'], LIMITS.sections).map(
      (raw): ConsentSection => {
        const section = asRecord(raw);
        return {
          id: id(section['id'], seen),
          title: check(requiredText(section['title'], 200)),
          intro: maybe(optionalText(section['intro'], 1000)),
          blocks: list(section['blocks'], LIMITS.blocks).map((b) =>
            block(b, seen),
          ),
        };
      },
    );
    checkConditions(sections);
    const raw = asRecord(input)['recommendations'];
    if (raw === undefined || raw === null) return ok({ sections });
    const layout = parseRecommendationLayout(
      raw,
      sections.flatMap((s) => s.blocks),
    );
    if (!layout.ok) return layout;
    return ok({ sections, recommendations: layout.value });
  } catch {
    return fail('invalid_template_body');
  }
}

export function parseConsentTemplateInput(
  input: unknown,
): Parsed<ConsentTemplateInput> {
  const body = asRecord(input);
  const key = body['key'];
  if (typeof key !== 'string' || !KEY.test(key))
    return fail('invalid_template_key');
  const name = requiredText(body['name'], 120);
  if (!name) return fail('invalid_template_name');
  const parsed = parseConsentTemplateBody(body['body']);
  if (!parsed.ok) return parsed;
  return ok({ key, name, body: parsed.value });
}
