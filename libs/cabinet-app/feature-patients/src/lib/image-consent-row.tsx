import { consentsApi } from '@org/cabinet-app-data-access';
import { t } from '@org/cabinet-app-util-i18n';
import { dateKey, type ImageConsent } from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { codeOf, displayDate, ErrorNote } from './shared';

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; consent: ImageConsent | null };

/**
 * Whether the doctor may post the patient's images, read from the
 * image-use answer of the newest signed consent form (never ticked here).
 */
export function ImageConsentRow({ patientId }: { patientId: string }) {
  const [state, setState] = useState<Load>({ status: 'loading' });

  useEffect(() => {
    let live = true;
    consentsApi
      .imageConsent(patientId)
      .then((consent) => live && setState({ status: 'ready', consent }))
      .catch(
        (err: unknown) =>
          live && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      live = false;
    };
  }, [patientId]);

  return (
    <div className="border-b border-line py-3 last:border-0">
      <dt className="text-[13px] uppercase tracking-wide text-muted">
        {t('patients.imageConsent')}
      </dt>
      <dd className="mt-1 text-ink">
        {state.status === 'loading' && (
          <span className="text-muted">{t('patients.loading')}</span>
        )}
        {state.status === 'error' && <ErrorNote code={state.code} />}
        {state.status === 'ready' && <Answer consent={state.consent} />}
      </dd>
    </div>
  );
}

function Answer({ consent }: { consent: ImageConsent | null }) {
  if (!consent)
    return <span className="text-muted">{t('patients.imageConsentNone')}</span>;
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <span
        className={`font-medium ${consent.allowed ? 'text-ok' : 'text-wine'}`}
      >
        <span aria-hidden="true">{consent.allowed ? '✓ ' : '✕ '}</span>
        {t(
          consent.allowed
            ? 'patients.imageConsentYes'
            : 'patients.imageConsentNo',
        )}
      </span>
      <span className="text-[14px] text-muted">
        {t('patients.imageConsentFrom', {
          form: consent.templateName,
          date: displayDate(dateKey(new Date(consent.signedAt))),
        })}
      </span>
    </span>
  );
}
