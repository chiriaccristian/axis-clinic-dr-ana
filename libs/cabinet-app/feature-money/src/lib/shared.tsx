import { ApiError } from '@org/cabinet-app-data-access';
import { errorMessage } from '@org/cabinet-app-util-i18n';
import type { ReactNode } from 'react';

export function codeOf(err: unknown): string {
  return err instanceof ApiError ? err.code : 'generic';
}

export const inputClass =
  'mt-1 block min-h-[48px] w-full rounded-xl border border-line bg-white px-3 text-ink focus:border-wine focus:outline-none';
export const primaryButton =
  'inline-flex min-h-[48px] items-center justify-center rounded-full bg-wine px-5 font-semibold text-ivory disabled:opacity-60';
export const secondaryButton =
  'inline-flex min-h-[44px] items-center justify-center rounded-full border border-line px-4 text-ink';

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

export function ErrorNote({ code }: { code: string | null }) {
  if (!code) return null;
  return (
    <p role="alert" className="text-wine">
      {errorMessage(code)}
    </p>
  );
}
