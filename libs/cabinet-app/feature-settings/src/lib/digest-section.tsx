import { catalogApi } from '@org/cabinet-app-data-access';
import { t } from '@org/cabinet-app-util-i18n';
import {
  dateKey,
  nextDigestEvening,
  PRACTICE_TIME_ZONE,
  timeKey,
  type DigestSettings,
} from '@org/cabinet-models';
import { useEffect, useState, type FormEvent } from 'react';
import { Field, FormError, inputClass, Section } from './form-parts';
import { codeOf } from './use-list';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const sentDay = new Intl.DateTimeFormat('ro-RO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: PRACTICE_TIME_ZONE,
});

function lastSent(at: string): string {
  const date = sentDay.format(new Date(at));
  return t('settings.digest.lastAt', {
    date: date.charAt(0).toUpperCase() + date.slice(1),
    time: timeKey(at),
  });
}

/**
 * The 22:00 e-mail: whether it is on (a switch pauses it and keeps the
 * address), where it goes, when it last went and when the next one goes.
 * The address is edited on demand.
 */
export function DigestSection() {
  const [settings, setSettings] = useState<DigestSettings | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    catalogApi
      .digest()
      .then((value) => {
        if (!active) return;
        setSettings(value);
        if (!value.email) setDraft('');
      })
      .catch((err: unknown) => active && setError(codeOf(err)));
    return () => {
      active = false;
    };
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = (draft ?? '').trim();
    if (value && !EMAIL.test(value)) return setError('invalid_email');
    setSaving(true);
    setError(null);
    catalogApi
      .setDigest(value || null)
      .then((result) => {
        setSettings(result);
        setDraft(result.email ? null : '');
      })
      .catch((err: unknown) => setError(codeOf(err)))
      .finally(() => setSaving(false));
  }

  function toggle() {
    if (!settings) return;
    setSaving(true);
    setError(null);
    catalogApi
      .setDigestEnabled(!settings.enabled)
      .then(setSettings)
      .catch((err: unknown) => setError(codeOf(err)))
      .finally(() => setSaving(false));
  }

  const hasEmail = Boolean(settings?.email);
  const on = hasEmail && Boolean(settings?.enabled);
  const editing = draft !== null;
  const now = new Date();
  const tonight =
    settings && nextDigestEvening(now, settings.lastDay) === dateKey(now);

  return (
    <Section title={t('settings.digest.title')} addLabel="">
      <form
        onSubmit={submit}
        noValidate
        aria-label={t('settings.digest.title')}
        className="rounded-2xl border border-line bg-ivory p-4"
      >
        {settings === null ? (
          error ? (
            <FormError code={error} />
          ) : (
            <p className="text-muted">{t('settings.loading')}</p>
          )
        ) : (
          <>
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[14px] font-semibold ${
                on ? 'bg-ok-soft text-ok' : 'bg-blush text-muted'
              }`}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-current"
              />
              {on ? t('settings.digest.active') : t('settings.digest.inactive')}
            </span>
            <p className="mt-3 text-[15px] text-muted">
              {t('settings.digest.intro')}
            </p>

            {hasEmail && (
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
                <span id="digest-switch" className="text-[16px] font-semibold">
                  {t('settings.digest.switch')}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-labelledby="digest-switch"
                  disabled={saving}
                  onClick={toggle}
                  className={`relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
                    on ? 'bg-wine' : 'bg-rose'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute top-1 h-6 w-6 rounded-full bg-ivory shadow transition-all ${
                      on ? 'left-7' : 'left-1'
                    }`}
                  />
                </button>
              </div>
            )}
            {hasEmail && !on && (
              <p className="mt-2 text-[15px] text-muted">
                {t('settings.digest.paused')}
              </p>
            )}
            {!editing && <FormError code={error} />}

            <div className="mt-4 border-t border-line pt-4">
              {editing ? (
                <div className="space-y-3">
                  <Field label={t('settings.digest.email')}>
                    <input
                      type="email"
                      inputMode="email"
                      className={inputClass}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                  </Field>
                  <p className="text-[15px] text-muted">
                    {hasEmail
                      ? t('settings.digest.clear')
                      : t('settings.digest.off')}
                  </p>
                  <FormError code={error} />
                  <div className="flex gap-3">
                    <button
                      type="submit"
                      disabled={saving}
                      className="min-h-[48px] flex-1 rounded-full bg-wine px-5 font-semibold text-ivory disabled:opacity-60 sm:flex-none"
                    >
                      {saving ? t('settings.saving') : t('settings.save')}
                    </button>
                    {hasEmail && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(null);
                          setError(null);
                        }}
                        className="min-h-[48px] flex-1 rounded-full border border-line px-5 text-ink sm:flex-none"
                      >
                        {t('settings.cancel')}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-[13px] font-bold uppercase tracking-wide text-muted">
                    {t('settings.digest.to')}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <span className="break-all text-[17px] font-semibold">
                      {settings.email}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraft(settings.email ?? '')}
                      className="min-h-[44px] shrink-0 font-semibold text-wine underline"
                    >
                      {t('settings.digest.change')}
                    </button>
                  </div>
                </>
              )}
            </div>

            {hasEmail && (
              <div className="mt-4 border-t border-line pt-4">
                <p className="text-[13px] font-bold uppercase tracking-wide text-muted">
                  {t('settings.digest.last')}
                </p>
                <p className="mt-1 text-[15px]">
                  {settings.lastSentAt
                    ? lastSent(settings.lastSentAt)
                    : t('settings.digest.never')}
                </p>
                {on && (
                  <p className="mt-1 text-[15px] text-muted">
                    {tonight
                      ? t('settings.digest.nextTonight')
                      : t('settings.digest.nextTomorrow')}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </form>
    </Section>
  );
}
