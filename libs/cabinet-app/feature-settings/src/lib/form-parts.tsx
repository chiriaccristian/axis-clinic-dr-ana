import { errorMessage, t } from '@org/cabinet-app-util-i18n';
import type { ReactNode } from 'react';

export const inputClass =
  'mt-1 block min-h-[48px] w-full rounded-xl border border-line bg-white px-3 text-ink focus:border-wine focus:outline-none';

/** A labelled field; the label wraps the control, so it names it. */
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

export function FormButtons({
  saving,
  onCancel,
}: {
  saving: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="flex gap-3 pt-2">
      <button
        type="submit"
        disabled={saving}
        className="min-h-[48px] flex-1 rounded-full bg-wine px-5 font-semibold text-ivory disabled:opacity-60 sm:flex-none"
      >
        {saving ? t('settings.saving') : t('settings.save')}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="min-h-[48px] flex-1 rounded-full border border-line px-5 text-ink sm:flex-none"
      >
        {t('settings.cancel')}
      </button>
    </div>
  );
}

export function FormError({ code }: { code: string | null }) {
  if (!code) return null;
  return (
    <p role="alert" className="text-wine">
      {errorMessage(code)}
    </p>
  );
}

/** Heading, add button and the body of one settings section. */
export function Section({
  title,
  addLabel,
  onAdd,
  children,
}: {
  title: string;
  addLabel: string;
  onAdd?: () => void;
  children: ReactNode;
}) {
  return (
    <section className="mt-8 first:mt-0">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-serif text-[24px] text-wine">{title}</h2>
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="min-h-[44px] rounded-full border border-wine px-4 font-medium text-wine"
          >
            {addLabel}
          </button>
        )}
      </div>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

export function ListStatus({
  status,
  code,
}: {
  status: 'loading' | 'error';
  code?: string;
}) {
  return status === 'loading' ? (
    <p className="text-muted">{t('settings.loading')}</p>
  ) : (
    <p role="alert" className="text-wine">
      {errorMessage(code ?? 'generic')}
    </p>
  );
}

export function InactiveBadge({ active }: { active: boolean }) {
  if (active) return null;
  return (
    <span className="ml-2 rounded-full bg-blush px-2 py-0.5 text-[12px] text-muted">
      {t('settings.inactive')}
    </span>
  );
}

/** One card holding a list, its rows split by thin lines. */
export const listClass =
  'divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ivory';
export const rowClass = 'flex items-center gap-3 px-4 py-3';
