import { isEmail } from './patient.model.js';
import { asRecord, fail, ok, optionalText, type Parsed } from './validation.js';

/**
 * Who provides the care, as printed at the top of consent forms: the
 * company and the doctor. Business data, not patient data. Each field may
 * be empty until the practice fills it in Settings.
 */
export interface PracticeProfile {
  /** The company, e.g. "Cabinet Exemplu S.R.L.". */
  legalName: string | null;
  /** CUI / CIF. */
  taxId: string | null;
  /** Trade register number (Reg. com.). */
  tradeRegister: string | null;
  /** Registered office address. */
  address: string | null;
  phone: string | null;
  /** The doctor's name as signed on forms, e.g. "Dr. Maria Exemplu". */
  doctorName: string | null;
  /** Specialty line, e.g. "medic specialist în chirurgie orală". */
  doctorTitle: string | null;
  /** The name patients know, e.g. "Clinica Exemplu by Dr. Maria". */
  brandName: string | null;
  /** The address patients may write to, shown in their e-mails. */
  contactEmail: string | null;
  /** How the doctor signs e-mails, e.g. "Dr. Maria". */
  signOffName: string | null;
}

const LIMITS: Record<keyof PracticeProfile, number> = {
  legalName: 150,
  taxId: 20,
  tradeRegister: 40,
  address: 300,
  phone: 20,
  doctorName: 120,
  doctorTitle: 200,
  brandName: 120,
  contactEmail: 200,
  signOffName: 80,
};

export const PRACTICE_PROFILE_FIELDS = Object.keys(
  LIMITS,
) as (keyof PracticeProfile)[];

export const EMPTY_PRACTICE_PROFILE: PracticeProfile = {
  legalName: null,
  taxId: null,
  tradeRegister: null,
  address: null,
  phone: null,
  doctorName: null,
  doctorTitle: null,
  brandName: null,
  contactEmail: null,
  signOffName: null,
};

/** Every field optional; one that is too long (or a bad contact e-mail) fails as `invalid_practice_<field>`. */
export function parsePracticeProfile(input: unknown): Parsed<PracticeProfile> {
  const body = asRecord(input);
  const profile = { ...EMPTY_PRACTICE_PROFILE };
  for (const field of PRACTICE_PROFILE_FIELDS) {
    const value = optionalText(body[field], LIMITS[field]);
    if (
      value === undefined ||
      (field === 'contactEmail' && value !== null && !isEmail(value))
    )
      return fail(`invalid_practice_${field}`);
    profile[field] = value;
  }
  return ok(profile);
}
