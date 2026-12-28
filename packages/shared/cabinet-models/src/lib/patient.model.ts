import {
  asRecord,
  fail,
  ok,
  optionalText,
  requiredText,
  type Parsed,
} from './validation.js';

/**
 * A patient's own data. All of it is personal and part of it is health
 * data (GDPR art. 9): the API stores it encrypted and never logs it.
 */
export interface PatientInput {
  lastName: string;
  firstName: string;
  /**
   * As typed; searched by its digits. Phone, e-mail and birth date are
   * required on save (parsePatientInput) but may be null on patients saved
   * before that rule.
   */
  phone: string | null;
  email: string | null;
  /** YYYY-MM-DD. */
  birthDate: string | null;
  /** Home or residence address, as written on consent forms. */
  address: string | null;
  /**
   * Allergies, conditions, treatments: anything medical worth knowing up
   * front, in one free text.
   */
  medicalNotes: string | null;
}

/**
 * Longest medical notes accepted. Signed forms add to the notes over the
 * years, so the room is generous.
 */
export const MEDICAL_NOTES_MAX = 50000;

export interface Patient extends PatientInput {
  id: string;
  /**
   * The patient's number in the practice (1, 2, 3…), given once when the
   * record is created and never reused; the start of every form's code.
   */
  number: number;
  createdAt: string;
  updatedAt: string;
}

/** What a list or a search shows: no medical fields. */
export type PatientSummary = Pick<
  Patient,
  'id' | 'lastName' | 'firstName' | 'phone' | 'birthDate'
>;

/**
 * What deleting a patient takes with it, shown before the doctor confirms.
 * `signedConsents` counts the forms with signatures (signed, refused or
 * completed): their PDFs are lost unless downloaded first.
 */
export interface PatientHistoryCounts {
  appointments: number;
  photos: number;
  consents: number;
  signedConsents: number;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A plausible e-mail address (the mail provider has the last word). */
export function isEmail(value: string): boolean {
  return EMAIL.test(value);
}
const PHONE = /^\+?[\d\s().-]{6,20}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar date between 1900 and today. */
function isPastDate(value: string, today: Date): boolean {
  const match = DATE.exec(value);
  if (!match) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    date.getUTCDate() === Number(match[3]) &&
    Number(match[1]) >= 1900 &&
    date.getTime() <= today.getTime()
  );
}

/** The fields a new or edited patient must have. */
export const REQUIRED_PATIENT_FIELDS = [
  'lastName',
  'firstName',
  'phone',
  'email',
  'birthDate',
] as const satisfies readonly (keyof PatientInput)[];

/** Every field the form checks, in the order it shows them. */
export type PatientField = keyof PatientInput;

/**
 * Every problem in a patient form at once, keyed by field, in form order:
 * the form highlights all of them, the API answers with the first.
 * Name, first name, phone, e-mail and birth date are required; patients
 * saved before that rule stay readable and are asked for them at the next
 * edit.
 */
export function patientFieldErrors(
  input: unknown,
  today: Date = new Date(),
): Partial<Record<PatientField, string>> {
  const body = asRecord(input);
  const errors: Partial<Record<PatientField, string>> = {};
  if (!requiredText(body['lastName'], 80))
    errors.lastName = 'invalid_last_name';
  if (!requiredText(body['firstName'], 80))
    errors.firstName = 'invalid_first_name';
  const phone = optionalText(body['phone'], 20);
  if (phone === null) errors.phone = 'missing_phone';
  else if (phone === undefined || !PHONE.test(phone))
    errors.phone = 'invalid_phone';
  const email = optionalText(body['email'], 200);
  if (email === null) errors.email = 'missing_email';
  else if (email === undefined || !EMAIL.test(email))
    errors.email = 'invalid_email';
  const birthDate = optionalText(body['birthDate'], 10);
  if (birthDate === null) errors.birthDate = 'missing_birth_date';
  else if (birthDate === undefined || !isPastDate(birthDate, today))
    errors.birthDate = 'invalid_birth_date';
  if (optionalText(body['address'], 300) === undefined)
    errors.address = 'invalid_address';
  if (optionalText(body['medicalNotes'], MEDICAL_NOTES_MAX) === undefined)
    errors.medicalNotes = 'invalid_medical_notes';
  return errors;
}

export function parsePatientInput(
  input: unknown,
  today: Date = new Date(),
): Parsed<PatientInput> {
  const [first] = Object.values(patientFieldErrors(input, today));
  if (first) return fail(first);
  const body = asRecord(input);
  // Checked above: each value is either valid text or empty.
  const text = (name: PatientField, max: number) =>
    optionalText(body[name], max) as string | null;
  return ok({
    lastName: String(body['lastName']).trim(),
    firstName: String(body['firstName']).trim(),
    phone: text('phone', 20),
    email: text('email', 200)?.toLowerCase() ?? null,
    birthDate: text('birthDate', 10),
    address: text('address', 300),
    medicalNotes: text('medicalNotes', MEDICAL_NOTES_MAX),
  });
}
