import { catalogApi } from '@org/cabinet-app-data-access';
import { t } from '@org/cabinet-app-util-i18n';
import { useEffect, useState, type FormEvent } from 'react';
import { Field, FormError, inputClass, Section } from './form-parts';
import { codeOf } from './use-list';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The address that gets tomorrow's agenda every evening at 22:00. */
export function DigestSection() {
  const [email, setEmail] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    catalogApi
      .digest()
      .then((value) => {
        if (!active) return;
        setEmail(value.email ?? '');
        setSaved(value.email);
      })
      .catch((err: unknown) => active && setError(codeOf(err)));
    return () => {
      active = false;
    };
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = (email ?? '').trim();
    if (value && !EMAIL.test(value)) return setError('invalid_email');
    setSaving(true);
    setError(null);
    catalogApi
      .setDigest(value || null)
      .then((result) => {
        setSaved(result.email);
        setEmail(result.email ?? '');
      })
      .catch((err: unknown) => setError(codeOf(err)))
      .finally(() => setSaving(false));
  }

  return (
    <Section title={t('settings.digest.title')} addLabel="">
      <form
        onSubmit={submit}
        noValidate
        aria-label={t('settings.digest.title')}
        className="space-y-3 rounded-2xl border border-line bg-ivory p-4"
      >
        <p className="text-muted">{t('settings.digest.intro')}</p>
        {email === null && !error ? (
          <p className="text-muted">{t('settings.loading')}</p>
        ) : (
          <Field label={t('settings.digest.email')}>
            <input
              type="email"
              inputMode="email"
              className={inputClass}
              value={email ?? ''}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
        )}
        <p className="text-[15px] text-muted">
          {saved
            ? t('settings.digest.on', { email: saved })
            : t('settings.digest.off')}
        </p>
        <FormError code={error} />
        <button
          type="submit"
          disabled={saving || email === null}
          className="min-h-[48px] rounded-full bg-wine px-5 font-semibold text-ivory disabled:opacity-60"
        >
          {saving ? t('settings.saving') : t('settings.save')}
        </button>
      </form>
    </Section>
  );
}
