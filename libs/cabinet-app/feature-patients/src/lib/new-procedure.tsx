import { consentsApi } from '@org/cabinet-app-data-access';
import { t } from '@org/cabinet-app-util-i18n';
import type { ConsentTemplate } from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { codeOf, ErrorNote, primaryButton, secondaryButton } from './shared';

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; templates: ConsentTemplate[] };

/**
 * The "Procedură" button next to Editează (same width): a pop-up to pick the
 * procedure, which starts its consent form on the tablet. `openAtStart` opens
 * the pop-up right away (after saving a new patient); it is then dismissed
 * with "Mai târziu".
 */
export function NewProcedure({
  patientId,
  openAtStart = false,
}: {
  patientId: string;
  openAtStart?: boolean;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(openAtStart);
  const [later, setLater] = useState(openAtStart);

  useEffect(() => {
    // Drop the one-time flag so a reload or Back does not open it again.
    if (openAtStart)
      navigate(location.pathname, { replace: true, state: null });
  }, [openAtStart, navigate, location.pathname]);

  function show() {
    setLater(false);
    setOpen(true);
  }
  return (
    <>
      <button
        type="button"
        className={`${primaryButton} w-[128px] px-0`}
        onClick={show}
      >
        {t('procedure.new')}
      </button>
      {open && (
        <ProcedureDialog
          patientId={patientId}
          dismissLabel={later ? 'procedure.later' : 'patients.cancel'}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function ProcedureDialog({
  patientId,
  dismissLabel,
  onClose,
}: {
  patientId: string;
  dismissLabel: 'procedure.later' | 'patients.cancel';
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [state, setState] = useState<Load>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    consentsApi
      .templates()
      .then(
        (all) =>
          live &&
          setState({
            status: 'ready',
            templates: all.filter((x) => x.active),
          }),
      )
      .catch(
        (err: unknown) =>
          live && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  function start(templateId: string) {
    setBusy(true);
    setError(null);
    consentsApi
      .start(patientId, templateId)
      .then((document) => navigate(`/consents/${document.id}`))
      .catch((err: unknown) => {
        setError(codeOf(err));
        setBusy(false);
      });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="procedure-title"
        className="w-full max-w-md rounded-2xl bg-ivory p-5 shadow-xl"
      >
        <h2 id="procedure-title" className="font-serif text-[24px] text-wine">
          {t('procedure.title')}
        </h2>
        {state.status === 'loading' && (
          <p className="mt-3 text-muted">{t('patients.loading')}</p>
        )}
        {state.status === 'error' && <ErrorNote code={state.code} />}
        {state.status === 'ready' &&
          (state.templates.length === 0 ? (
            <p className="mt-3 text-muted">{t('consents.noTemplates')}</p>
          ) : (
            <>
              <p className="mt-2 text-muted">{t('procedure.intro')}</p>
              <ul className="mt-4 space-y-2" aria-label={t('procedure.list')}>
                {state.templates.map((x) => (
                  <li key={x.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => start(x.id)}
                      className="flex min-h-[56px] w-full items-center rounded-2xl border border-line bg-white px-4 text-left font-medium text-ink hover:border-wine disabled:opacity-60"
                    >
                      {x.name}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ))}
        <ErrorNote code={error} />
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            className={secondaryButton}
            disabled={busy}
            onClick={onClose}
          >
            {t(dismissLabel)}
          </button>
        </div>
      </div>
    </div>
  );
}
