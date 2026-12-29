import type { ConsentBlock } from './consent-template.model.js';
import { asRecord, fail, ok, type Parsed } from './validation.js';

/**
 * The practice's own designed page of advice after a procedure (e.g. a
 * product's "Recomandări după procedură"), sent with the signed forms.
 * Its picture is uploaded in Settings; the form says where on the picture
 * the app writes the procedure's details and the doctor's signature
 * (Cristian, 2026-12-28).
 */

/** Data printed on the sheet that does not come from an answer. */
export type RecommendationValue =
  'patient.name' | 'document.date' | 'document.code';

/**
 * One line of the sheet's details box. `x`, `y` (the line the text sits
 * on) and `width` are pixels of the picture the layout was measured on.
 */
export interface RecommendationField {
  /** An answer of the form (field text, picked option labels)… */
  block: string | null;
  /** …or data of the document; exactly one of the two. */
  value: RecommendationValue | null;
  /**
   * With a choice or multi block: a tick box on the picture, marked "X"
   * when this option is picked (e.g. LIFT / GLOW). Left out otherwise, so
   * layouts without tick boxes keep their hash.
   */
  option?: string;
  x: number;
  y: number;
  width: number;
}

/** Where the doctor's signature goes (a box, top-left corner and size). */
export interface RecommendationSignature {
  /** The form's signature place whose image is copied. */
  block: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RecommendationLayout {
  /** The size of the picture the positions were measured on. */
  width: number;
  height: number;
  fields: RecommendationField[];
  signature: RecommendationSignature | null;
}

/** The uploaded picture of a form's sheet, as Settings shows it. */
export interface RecommendationImage {
  contentType: RecommendationImageType;
  sizeBytes: number;
  updatedAt: string;
}

export const RECOMMENDATION_IMAGE_TYPES = ['image/jpeg', 'image/png'] as const;
export type RecommendationImageType =
  (typeof RECOMMENDATION_IMAGE_TYPES)[number];

/** 5 MB: a page designed for the screen, sharp enough to print. */
export const MAX_RECOMMENDATION_IMAGE_BYTES = 5 * 1024 * 1024;

const VALUES: RecommendationValue[] = [
  'patient.name',
  'document.date',
  'document.code',
];
const MAX_SIDE = 20000;
const MAX_FIELDS = 20;

class Invalid extends Error {}

function size(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > MAX_SIDE
  )
    throw new Invalid();
  return value;
}

/** A position inside the picture: 0 ≤ value, value + extent ≤ side. */
function within(value: unknown, extent: number, side: number): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value + extent > side
  )
    throw new Invalid();
  return value;
}

function field(
  raw: unknown,
  layout: { width: number; height: number },
  byId: Map<string, ConsentBlock>,
): RecommendationField {
  const input = asRecord(raw);
  const block = input['block'] ?? null;
  const value = input['value'] ?? null;
  if ((block === null) === (value === null)) throw new Invalid();
  const target = typeof block === 'string' ? byId.get(block) : undefined;
  if (
    block !== null &&
    target?.type !== 'field' &&
    target?.type !== 'choice' &&
    target?.type !== 'multi'
  )
    throw new Invalid();
  if (value !== null && !VALUES.includes(value as RecommendationValue))
    throw new Invalid();
  const option = input['option'];
  const options =
    target?.type === 'choice' || target?.type === 'multi' ? target.options : [];
  if (option !== undefined && !options.some((o) => o.id === option))
    throw new Invalid();
  const width = size(input['width']);
  return {
    block: block as string | null,
    value: value as RecommendationValue | null,
    ...(option === undefined ? {} : { option: option as string }),
    x: within(input['x'], width, layout.width),
    y: within(input['y'], 0, layout.height),
    width,
  };
}

function signature(
  raw: unknown,
  layout: { width: number; height: number },
  byId: Map<string, ConsentBlock>,
): RecommendationSignature | null {
  if (raw === undefined || raw === null) return null;
  const input = asRecord(raw);
  const block = input['block'];
  if (typeof block !== 'string' || byId.get(block)?.type !== 'signature')
    throw new Invalid();
  const width = size(input['width']);
  const height = size(input['height']);
  return {
    block,
    x: within(input['x'], width, layout.width),
    y: within(input['y'], height, layout.height),
    width,
    height,
  };
}

/**
 * Checks a form's `recommendations` layout against the form's blocks:
 * answers must name blocks that take one, the signature a signature place,
 * and every position must fall inside the picture.
 */
export function parseRecommendationLayout(
  input: unknown,
  blocks: ConsentBlock[],
): Parsed<RecommendationLayout> {
  try {
    const body = asRecord(input);
    const layout = { width: size(body['width']), height: size(body['height']) };
    const byId = new Map(blocks.map((b) => [b.id, b]));
    const fields = body['fields'];
    if (!Array.isArray(fields) || fields.length > MAX_FIELDS)
      throw new Invalid();
    return ok({
      ...layout,
      fields: fields.map((f) => field(f, layout, byId)),
      signature: signature(body['signature'], layout, byId),
    });
  } catch {
    return fail('invalid_recommendations');
  }
}

/** Whether an uploaded file's type is one the sheet takes. */
export function isRecommendationImageType(
  value: unknown,
): value is RecommendationImageType {
  return RECOMMENDATION_IMAGE_TYPES.includes(value as RecommendationImageType);
}
