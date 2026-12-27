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
  /** As typed; searched by its digits. */
  phone: string | null;
  email: string | null;
  /** YYYY-MM-DD. */
  birthDate: string | null;
  /** Home or residence address, as written on consent forms. */
  address: string | null;
  allergies: string | null;
  /** Conditions, treatments, anything medical worth knowing up front. */
  medicalNotes: string | null;
  /**
   * When the patient signed the paper consent for clinical photos
   * (YYYY-MM-DD); null = no consent, so no photos may be taken.
   */
  photoConsentOn: string | null;
}

export interface Patient extends PatientInput {
  id: string;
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

export function parsePatientInput(
  input: unknown,
  today: Date = new Date(),
): Parsed<PatientInput> {
  const body = asRecord(input);
  const lastName = requiredText(body['lastName'], 80);
  if (!lastName) return fail('invalid_last_name');
  const firstName = requiredText(body['firstName'], 80);
  if (!firstName) return fail('invalid_first_name');
  const phone = optionalText(body['phone'], 20);
  if (phone === undefined || (phone !== null && !PHONE.test(phone)))
    return fail('invalid_phone');
  const email = optionalText(body['email'], 200);
  if (email === undefined || (email !== null && !EMAIL.test(email)))
    return fail('invalid_email');
  const birthDate = optionalText(body['birthDate'], 10);
  if (
    birthDate === undefined ||
    (birthDate !== null && !isPastDate(birthDate, today))
  )
    return fail('invalid_birth_date');
  const address = optionalText(body['address'], 300);
  if (address === undefined) return fail('invalid_address');
  const allergies = optionalText(body['allergies'], 2000);
  if (allergies === undefined) return fail('invalid_allergies');
  const medicalNotes = optionalText(body['medicalNotes'], 10000);
  if (medicalNotes === undefined) return fail('invalid_medical_notes');
  const photoConsentOn = optionalText(body['photoConsentOn'], 10);
  if (
    photoConsentOn === undefined ||
    (photoConsentOn !== null && !isPastDate(photoConsentOn, today))
  )
    return fail('invalid_photo_consent');
  return ok({
    lastName,
    firstName,
    phone,
    email: email?.toLowerCase() ?? null,
    birthDate,
    address,
    allergies,
    medicalNotes,
    photoConsentOn,
  });
}
