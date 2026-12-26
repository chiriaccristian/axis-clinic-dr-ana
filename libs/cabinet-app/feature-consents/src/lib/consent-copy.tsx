import { ApiError, consentsApi } from '@org/cabinet-app-data-access';
import {
  errorMessage,
  formatShortDate,
  formatTime,
  t,
} from '@org/cabinet-app-util-i18n';
import type { ConsentDocument } from '@org/cabinet-models';
import { useState } from 'react';

const inputClass =
  'mt-1 block min-h-[52px] w-full rounded-xl border border-line bg-white px-3 text-[17px] text-ink focus:border-wine focus:outline-none';

function codeOf(err: unknown): string {
  return err instanceof ApiError ? err.code : 'generic';
}

/**
 * On the tablet: the patient asks for the signed copy and checks the
 * address (from the record, or typed). Saved when ticked or edited.
 */
export function CopyRequest({
  document,
  suggested,
  onSaved,
}: {
  document: ConsentDocument;
  suggested: string | null;
  onSaved: (document: ConsentDocument) => void;
}) {
  const [wanted, setWanted] = useState(document.copyEmail !== null);
  const [email, setEmail] = useState(document.copyEmail ?? suggested ?? '');
  const [error, setError] = useState<string | null>(null);

  function save(next: string | null) {
    setError(null);
    consentsApi
      .setCopy(document.id, next)
      .then(onSaved)
      .catch((err: unknown) => setError(codeOf(err)));
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-ivory p-3">
      <p className="font-medium text-ink">{t('consents.copy.title')}</p>
      <label className="flex items-start gap-3 text-ink">
        <input
          type="checkbox"
          className="mt-1 size-6 accent-wine"
          checked={wanted}
          onChange={(e) => {
            setWanted(e.target.checked);
            save(e.target.checked && email.trim() ? email : null);
          }}
        />
        {t('consents.copy.want')}
      </label>
      {wanted && (
        <>
          <label className="block font-medium text-ink">
            {t('consents.copy.email')}
            <input
              type="email"
              inputMode="email"
              autoComplete="off"
              className={inputClass}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => save(email.trim() ? email : null)}
            />
          </label>
          <p className="text-[14px] text-muted">{t('consents.copy.when')}</p>
        </>
      )}
      {error && (
        <p role="alert" className="text-wine">
          {errorMessage(error)}
        </p>
      )}
    </div>
  );
}

/** Once the form is final: whether the copy went out, and sending it. */
export function CopyPanel({
  document,
  suggested,
}: {
  document: ConsentDocument;
  suggested: string | null;
}) {
  const [current, setCurrent] = useState(document);
  const [email, setEmail] = useState(document.copyEmail ?? suggested ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (current.copySentAt && current.copyEmail)
    return (
      <p role="status" className="mt-4 text-ink">
        {t('consents.copy.sent', {
          email: current.copyEmail,
          date: formatShortDate(current.copySentAt),
          time: formatTime(current.copySentAt),
        })}
      </p>
    );

  function send() {
    setBusy(true);
    setError(null);
    consentsApi
      .setCopy(current.id, email.trim() || null)
      .then(() => consentsApi.sendCopy(current.id))
      .then(setCurrent)
      .catch((err: unknown) => setError(codeOf(err)))
      .finally(() => setBusy(false));
  }

  return (
    <div className="mt-6 space-y-3 rounded-2xl border border-line bg-ivory p-4">
      <h2 className="font-serif text-[22px] text-wine">
        {t('consents.copy.title')}
      </h2>
      <p className="text-ink">
        {t(current.copyEmail ? 'consents.copy.pending' : 'consents.copy.none')}
      </p>
      <label className="block font-medium text-ink">
        {t('consents.copy.email')}
        <input
          type="email"
          className={inputClass}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <button
        type="button"
        className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-wine px-6 font-semibold text-ivory disabled:opacity-60"
        disabled={busy || !email.trim()}
        onClick={send}
      >
        {t('consents.copy.send')}
      </button>
      {error && (
        <p role="alert" className="text-wine">
          {errorMessage(error)}
        </p>
      )}
    </div>
  );
}
