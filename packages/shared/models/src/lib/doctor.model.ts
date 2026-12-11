import {
  cleanServiceName as cleanName,
  serviceNameKey as nameKey,
} from './service.model.js';

/** A client of the laboratory, as `GET /api/doctors` returns it. */
export interface LabDoctor {
  id: string;
  tenantId: string;
  /** As the lab writes it, e.g. "Dr. Ionescu" or a clinic name. */
  name: string;
  clinic: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Body of `POST /api/doctors` and `PUT /api/doctors/:id`. */
export interface DoctorInput {
  name: string;
  clinic?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
  /** Only on update: false hides the doctor from new work. */
  active?: boolean;
}

/** Body of `POST /api/doctors/import`. */
export interface DoctorListImportInput {
  names: string[];
}

/** What `POST /api/doctors/import` did. */
export interface DoctorListImportResult {
  created: number;
  /** Already known; inactive ones among them are made active again. */
  existing: number;
}

export const DOCTOR_NAME_MAX = 120;
export const DOCTOR_TEXT_MAX = 500;
export const DOCTOR_LIST_MAX_ITEMS = 1000;

/** Same spacing rule as service names. */
export const cleanDoctorName = cleanName;

/** "Dr. Pop  Ana" and "dr.pop ana" are the same doctor. */
export const doctorNameKey = nameKey;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+\d][\d\s().-]{5,39}$/;

export type DoctorInputError =
  | 'invalid_name'
  | 'invalid_clinic'
  | 'invalid_city'
  | 'invalid_phone'
  | 'invalid_email'
  | 'invalid_notes'
  | 'invalid_active';

function optionalText(
  value: unknown,
  error: DoctorInputError,
  pattern?: RegExp,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > DOCTOR_TEXT_MAX) throw error;
  const trimmed = value.trim();
  if (trimmed === '') return null;
  if (pattern && !pattern.test(trimmed)) throw error;
  return trimmed;
}

/**
 * Checks an unknown request body. Returns the clean input or the code of the
 * first invalid field. `partial` allows leaving the name out (updates).
 */
export function validateDoctorInput(
  raw: unknown,
  options: { partial?: boolean } = {},
):
  | { ok: true; value: Partial<DoctorInput> }
  | { ok: false; error: DoctorInputError } {
  if (typeof raw !== 'object' || raw === null)
    return { ok: false, error: 'invalid_name' };
  const body = raw as Record<string, unknown>;
  const value: Partial<DoctorInput> = {};
  try {
    if (body['name'] !== undefined || !options.partial) {
      const name = body['name'];
      if (typeof name !== 'string') throw 'invalid_name';
      const clean = cleanDoctorName(name);
      if (clean === '' || clean.length > DOCTOR_NAME_MAX) throw 'invalid_name';
      value.name = clean;
    }
    const fields: Array<[keyof DoctorInput, DoctorInputError, RegExp?]> = [
      ['clinic', 'invalid_clinic'],
      ['city', 'invalid_city'],
      ['phone', 'invalid_phone', PHONE_PATTERN],
      ['email', 'invalid_email', EMAIL_PATTERN],
      ['notes', 'invalid_notes'],
    ];
    for (const [field, error, pattern] of fields) {
      const text = optionalText(body[field], error, pattern);
      if (text !== undefined)
        (value as Record<string, unknown>)[field] =
          field === 'email' && text ? text.toLowerCase() : text;
    }
    const active = body['active'];
    if (active !== undefined) {
      if (typeof active !== 'boolean') throw 'invalid_active';
      value.active = active;
    }
  } catch (error) {
    return { ok: false, error: error as DoctorInputError };
  }
  return { ok: true, value };
}

/** Lines that are column titles in the lab's sheet, not doctors. */
const HEADER_KEYS = new Set(
  ['Doctor', 'Doctorul', 'Doctori', 'Lista Doctori', 'Lista Dr', 'Medic'].map(
    nameKey,
  ),
);

export interface ParsedDoctorList {
  /** One name per doctor, first spelling kept, in list order. */
  names: string[];
  /** Lines naming a doctor already listed above. */
  repeated: Array<{ line: number; name: string; sameAsLine: number }>;
  /** Column titles and over-long lines that were left out. */
  skipped: Array<{ line: number; text: string }>;
}

/**
 * Reads doctor names pasted from a spreadsheet column, one per line.
 * Only the first cell of a line counts (Excel separates cells with tabs).
 */
export function parseDoctorList(text: string): ParsedDoctorList {
  const firstLine = new Map<string, number>();
  const result: ParsedDoctorList = { names: [], repeated: [], skipped: [] };
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const name = cleanDoctorName(raw.split('\t')[0] ?? '');
    if (name === '') return;
    const key = nameKey(name);
    if (HEADER_KEYS.has(key) || name.length > DOCTOR_NAME_MAX) {
      result.skipped.push({ line, text: name });
      return;
    }
    const seen = firstLine.get(key);
    if (seen !== undefined) {
      result.repeated.push({ line, name, sameAsLine: seen });
      return;
    }
    firstLine.set(key, line);
    result.names.push(name);
  });
  return result;
}

/** Which names are new and which the lab already has. */
export function planDoctorListImport<
  D extends { id: string; name: string; active: boolean },
>(
  known: readonly D[],
  names: readonly string[],
): { create: string[]; existing: D[] } {
  const byKey = new Map(known.map((d) => [nameKey(d.name), d]));
  const plan: { create: string[]; existing: D[] } = {
    create: [],
    existing: [],
  };
  const seen = new Set<string>();
  for (const name of names) {
    const key = nameKey(name);
    if (seen.has(key)) continue;
    seen.add(key);
    const doctor = byKey.get(key);
    if (doctor) plan.existing.push(doctor);
    else plan.create.push(cleanDoctorName(name));
  }
  return plan;
}
