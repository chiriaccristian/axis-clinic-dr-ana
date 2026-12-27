import { ApiError } from '@org/cabinet-app-data-access';
import { errorMessage, t } from '@org/cabinet-app-util-i18n';
import type { PatientSummary } from '@org/cabinet-models';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function codeOf(err: unknown): string {
  return err instanceof ApiError ? err.code : 'generic';
}

const inputBase =
  'mt-1 block min-h-[48px] w-full rounded-xl px-3 text-ink focus:outline-none';

export const inputClass = `${inputBase} border border-line bg-white focus:border-wine`;

export const primaryButton =
  'inline-flex min-h-[48px] items-center justify-center rounded-full bg-wine px-5 font-semibold text-ivory disabled:opacity-60';

export const secondaryButton =
  'inline-flex min-h-[48px] items-center justify-center rounded-full border border-line px-5 text-ink';

/** "1990-02-28" → "28.02.1990". */
export function displayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}.${month}.${year}`;
}

/** Whole years on `today` (Bucharest calendar is close enough for an age). */
export function ageOn(isoDate: string, today: Date): number {
  const [year, month, day] = isoDate.split('-').map(Number);
  let age = today.getFullYear() - year;
  const beforeBirthday =
    today.getMonth() + 1 < month ||
    (today.getMonth() + 1 === month && today.getDate() < day);
  if (beforeBirthday) age -= 1;
  return age;
}

export function fullName(
  patient: Pick<PatientSummary, 'lastName' | 'firstName'>,
) {
  return `${patient.lastName} ${patient.firstName}`;
}

export function ErrorNote({ code }: { code: string | null }) {
  if (!code) return null;
  return (
    <p role="alert" className="text-wine">
      {errorMessage(code)}
    </p>
  );
}

/** A field to fix: alert border and tint, apart from the wine accent. */
export const invalidInputClass = `${inputBase} border-2 border-alert bg-alert-soft`;

/**
 * A labelled form field. `required` adds the "obligatoriu" mark; `error`
 * (with `errorId`, which the input names in aria-describedby) shows what
 * to fix under the field, in the alert colour.
 */
export function Field({
  label,
  children,
  required = false,
  error = null,
  errorId,
}: {
  label: string;
  children: ReactNode;
  required?: boolean;
  error?: string | null;
  errorId?: string;
}) {
  return (
    <div>
      <label
        className={`block text-[15px] font-medium ${error ? 'text-alert' : 'text-ink'}`}
      >
        {label}
        {required && ' '}
        {required && (
          <span className="ml-1 text-[13px] font-normal text-muted">
            ({t('patients.required')})
          </span>
        )}
        {children}
      </label>
      {error && (
        <p id={errorId} className="mt-1 text-[14px] font-medium text-alert">
          {errorMessage(error)}
        </p>
      )}
    </div>
  );
}

export function BackLink({ to }: { to: string }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-[44px] items-center text-wine underline"
    >
      {t('patients.back')}
    </Link>
  );
}
