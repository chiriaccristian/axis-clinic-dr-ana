import { ApiError } from '@org/cabinet-app-data-access';
import { errorMessage, t } from '@org/cabinet-app-util-i18n';
import type { PatientSummary } from '@org/cabinet-models';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function codeOf(err: unknown): string {
  return err instanceof ApiError ? err.code : 'generic';
}

export const inputClass =
  'mt-1 block min-h-[48px] w-full rounded-xl border border-line bg-white px-3 text-ink focus:border-wine focus:outline-none';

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

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-[15px] font-medium text-ink">
      {label}
      {children}
    </label>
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
