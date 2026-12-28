import { catalogApi } from '@org/cabinet-app-data-access';
import { t, type MessageKey } from '@org/cabinet-app-util-i18n';
import {
  parsePracticeProfile,
  PRACTICE_PROFILE_FIELDS,
  type PracticeProfile,
} from '@org/cabinet-models';
import { useEffect, useState, type FormEvent } from 'react';
import { Field, FormError, inputClass, Section } from './form-parts';
import { codeOf } from './use-list';

type Values = Record<keyof PracticeProfile, string>;

const LABELS: Record<keyof PracticeProfile, MessageKey> = {
  legalName: 'settings.practice.legalName',
  taxId: 'settings.practice.taxId',
  tradeRegister: 'settings.practice.tradeRegister',
  address: 'settings.practice.address',
  phone: 'settings.practice.phone',
  doctorName: 'settings.practice.doctorName',
  doctorTitle: 'settings.practice.doctorTitle',
  brandName: 'settings.practice.brandName',
  contactEmail: 'settings.practice.contactEmail',
  signOffName: 'settings.practice.signOffName',
};

function valuesOf(profile: PracticeProfile): Values {
  const values = {} as Values;
  for (const field of PRACTICE_PROFILE_FIELDS)
    values[field] = profile[field] ?? '';
  return values;
}

/**
 * Some fields of the practice profile: the company and doctor printed on
 * consent forms, or how the practice signs its e-mails. The whole profile is
 * loaded and saved, so the fields shown elsewhere stay as they are.
 */
export function PracticeSection({
  fields,
  title,
  intro,
}: {
  fields: readonly (keyof PracticeProfile)[];
  title: MessageKey;
  intro: MessageKey;
}) {
  const [values, setValues] = useState<Values | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    catalogApi
      .practice()
      .then((profile) => active && setValues(valuesOf(profile)))
      .catch((err: unknown) => active && setError(codeOf(err)));
    return () => {
      active = false;
    };
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parsePracticeProfile(values);
    if (!parsed.ok) return setError(parsed.code);
    setSaving(true);
    setSaved(false);
    setError(null);
    catalogApi
      .setPractice(parsed.value)
      .then((profile) => {
        setValues(valuesOf(profile));
        setSaved(true);
      })
      .catch((err: unknown) => setError(codeOf(err)))
      .finally(() => setSaving(false));
  }

  return (
    <Section title={t(title)} addLabel="">
      <form
        onSubmit={submit}
        noValidate
        aria-label={t(title)}
        className="space-y-4 rounded-2xl border border-line bg-ivory p-4"
      >
        {values === null ? (
          error ? (
            <FormError code={error} />
          ) : (
            <p className="text-muted">{t('settings.loading')}</p>
          )
        ) : (
          <>
            <p className="text-[15px] text-muted">{t(intro)}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map((field) => (
                <Field key={field} label={t(LABELS[field])}>
                  <input
                    className={inputClass}
                    autoComplete="off"
                    value={values[field]}
                    onChange={(e) => {
                      const value = e.target.value;
                      setSaved(false);
                      setValues((current) =>
                        current ? { ...current, [field]: value } : current,
                      );
                    }}
                  />
                </Field>
              ))}
            </div>
            <FormError code={error} />
            {saved && (
              <p role="status" className="text-ok">
                {t('settings.practice.saved')}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] w-full rounded-full bg-wine px-5 font-semibold text-ivory disabled:opacity-60 sm:w-auto"
            >
              {saving ? t('settings.saving') : t('settings.save')}
            </button>
          </>
        )}
      </form>
    </Section>
  );
}
