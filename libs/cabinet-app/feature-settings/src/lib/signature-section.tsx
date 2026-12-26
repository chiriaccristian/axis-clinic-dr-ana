import { signatureApi } from '@org/cabinet-app-data-access';
import { formatDate, t } from '@org/cabinet-app-util-i18n';
import { SignaturePad } from '@org/cabinet-app-ui-signature';
import type { SignatureSettings } from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { FormError, Section } from './form-parts';
import { codeOf } from './use-list';

const primary =
  'min-h-[48px] flex-1 rounded-full bg-wine px-5 font-semibold text-ivory disabled:opacity-60 sm:flex-none';
const secondary =
  'min-h-[48px] flex-1 rounded-full border border-line px-5 text-ink sm:flex-none';

/**
 * The logged-in user's own signature: drawn once here, then placed on the
 * consent forms they confirm. Nobody else can see or change it.
 */
export function SignatureSection() {
  const [settings, setSettings] = useState<SignatureSettings | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    signatureApi
      .get()
      .then((value) => {
        if (!active) return;
        setSettings(value);
        setDrawing(!value.image);
      })
      .catch((err: unknown) => active && setError(codeOf(err)));
    return () => {
      active = false;
    };
  }, []);

  function run(action: () => Promise<SignatureSettings>) {
    setBusy(true);
    setError(null);
    action()
      .then((value) => {
        setSettings(value);
        setDraft(null);
        setDrawing(!value.image);
      })
      .catch((err: unknown) => setError(codeOf(err)))
      .finally(() => setBusy(false));
  }

  const save = () => draft && run(() => signatureApi.save(draft));
  const remove = () =>
    run(() =>
      signatureApi.remove().then(() => ({ image: null, updatedAt: null })),
    );

  return (
    <Section title={t('settings.signature.title')} addLabel="">
      <div className="space-y-3 rounded-2xl border border-line bg-ivory p-4">
        {settings === null ? (
          error ? (
            <FormError code={error} />
          ) : (
            <p className="text-muted">{t('settings.loading')}</p>
          )
        ) : (
          <>
            <p className="text-[15px] text-muted">
              {t('settings.signature.intro')}
            </p>
            {drawing ? (
              <>
                <SignaturePad
                  label={t('settings.signature.pad')}
                  clearLabel={t('settings.signature.clear')}
                  onChange={setDraft}
                />
                <FormError code={error} />
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={save}
                    disabled={busy || !draft}
                    className={primary}
                  >
                    {busy ? t('settings.saving') : t('settings.save')}
                  </button>
                  {settings.image && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawing(false);
                        setDraft(null);
                      }}
                      className={secondary}
                    >
                      {t('settings.cancel')}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <img
                  src={settings.image ?? ''}
                  alt={t('settings.signature.saved')}
                  className="h-[120px] w-full rounded-xl border border-line bg-white object-contain"
                />
                {settings.updatedAt && (
                  <p className="text-[15px] text-muted">
                    {t('settings.signature.savedOn', {
                      date: formatDate(settings.updatedAt),
                    })}
                  </p>
                )}
                <FormError code={error} />
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setDrawing(true)}
                    className={secondary}
                  >
                    {t('settings.signature.redraw')}
                  </button>
                  <button
                    type="button"
                    onClick={remove}
                    disabled={busy}
                    className={secondary}
                  >
                    {t('settings.signature.remove')}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Section>
  );
}
