import { patientsApi } from '@org/cabinet-app-data-access';
import { t } from '@org/cabinet-app-util-i18n';
import type { PatientHistoryCounts } from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { codeOf, ErrorNote, primaryButton, secondaryButton } from './shared';

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; counts: PatientHistoryCounts };

/**
 * Deletes the patient with the whole history, after a warning pop-up that
 * says what goes with the record. Cannot be undone.
 */
export function PatientDelete({
  patientId,
  name,
}: {
  patientId: string;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="mt-10 border-t border-line pt-6">
      <button
        type="button"
        className="min-h-[44px] text-wine underline"
        onClick={() => setOpen(true)}
      >
        {t('patients.delete')}
      </button>
      {open && (
        <DeleteDialog
          patientId={patientId}
          name={name}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}

function DeleteDialog({
  patientId,
  name,
  onClose,
}: {
  patientId: string;
  name: string;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [state, setState] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    patientsApi
      .historyCounts(patientId)
      .then((counts) => live && setState({ status: 'ready', counts }))
      .catch(
        (err: unknown) =>
          live && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      live = false;
    };
  }, [patientId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  function confirm() {
    setBusy(true);
    setError(null);
    patientsApi
      .remove(patientId)
      .then(() => navigate('/patients', { replace: true }))
      .catch((err: unknown) => {
        setError(codeOf(err));
        setBusy(false);
      });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 sm:items-center">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-title"
        aria-describedby="delete-text"
        className="w-full max-w-md rounded-2xl bg-ivory p-5 shadow-xl"
      >
        <h2 id="delete-title" className="font-serif text-[24px] text-wine">
          {t('patients.deleteTitle')}
        </h2>
        <div id="delete-text" className="mt-3 space-y-3 text-ink">
          <p>{t('patients.deleteIntro', { name })}</p>
          {state.status === 'loading' && (
            <p className="text-muted">{t('patients.loading')}</p>
          )}
          {state.status === 'ready' && (
            <ul className="list-disc pl-5">
              <li>
                {t('patients.deleteAppointments', {
                  count: state.counts.appointments,
                })}
              </li>
              <li>
                {t('patients.deletePhotos', { count: state.counts.photos })}
              </li>
              <li>
                {t('patients.deleteConsents', {
                  count: state.counts.consents,
                  signed: state.counts.signedConsents,
                })}
              </li>
            </ul>
          )}
          <p className="font-semibold text-wine">
            {t('patients.deleteWarning')}
          </p>
        </div>
        {state.status === 'error' && <ErrorNote code={state.code} />}
        <ErrorNote code={error} />
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            className={secondaryButton}
            disabled={busy}
            onClick={onClose}
          >
            {t('patients.cancel')}
          </button>
          <button
            type="button"
            className={primaryButton}
            disabled={busy || state.status !== 'ready'}
            onClick={confirm}
          >
            {busy ? t('patients.deleting') : t('patients.deleteConfirm')}
          </button>
        </div>
      </div>
    </div>
  );
}
