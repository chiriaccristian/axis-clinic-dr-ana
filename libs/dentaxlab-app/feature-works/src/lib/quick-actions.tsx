import { useSession } from '@org/dentaxlab-app-data-access-auth';
import { t } from '@org/dentaxlab-app-util-i18n';
import { useCallback, useEffect, useState } from 'react';
import {
  matchPath,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import { QrScanner } from './qr-scanner';
import { worksPath } from './work-paths';

/** Pages where the button would only cover the form's own buttons. */
const FORM_PATHS = ['/works/new', '/works/:id/edit'];

function PlusIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7">
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function NewWorkIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6">
      <g fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="4.5" y="3.5" width="15" height="17" rx="1" />
        <path d="M12 8.5v8M8 12.5h8" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function ScanIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      >
        <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
        <path d="M8 12h8" />
      </g>
    </svg>
  );
}

const actionClass =
  'flex min-h-[48px] cursor-pointer items-center gap-3 rounded-full border border-line bg-ivory py-2 pr-5 pl-3 text-[15px] font-medium text-wine shadow-md';

/**
 * Phones only: a round "+" button above the tab bar. It opens two shortcuts,
 * a new work (any lab role; a super admin once a laboratory is chosen) and the in-app QR scanner
 * that opens the work on a scanned label.
 */
export function QuickActions() {
  const { state } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [scanning, setScanning] = useState(false);

  // Back button or any other navigation closes the menu and the camera.
  useEffect(() => {
    setOpen(false);
    setScanning(false);
  }, [location.key]);

  const closeScanner = useCallback(() => setScanning(false), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (state.status !== 'authenticated') return null;
  if (FORM_PATHS.some((path) => matchPath(path, location.pathname)))
    return null;

  const { role } = state.user;
  // A super admin works on the laboratory chosen in the page (`?lab=`).
  const lab =
    role === 'super_admin' ? (params.get('lab') ?? undefined) : undefined;
  const canAdd = role !== 'super_admin' || !!lab;

  return (
    <div className="sm:hidden">
      {open && (
        <button
          type="button"
          aria-label={t('quick.close')}
          tabIndex={-1}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[6] cursor-default border-0 bg-black/30"
        />
      )}
      <div className="fixed right-4 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[7] flex flex-col items-end gap-3">
        {open && (
          <ul
            id="quick-actions"
            className="m-0 flex list-none flex-col items-end gap-3 p-0"
          >
            {canAdd && (
              <li>
                <button
                  type="button"
                  className={actionClass}
                  onClick={() => navigate(worksPath('/works/new', lab))}
                >
                  <NewWorkIcon />
                  {t('quick.newWork')}
                </button>
              </li>
            )}
            <li>
              <button
                type="button"
                className={actionClass}
                onClick={() => {
                  setOpen(false);
                  setScanning(true);
                }}
              >
                <ScanIcon />
                {t('quick.scan')}
              </button>
            </li>
          </ul>
        )}
        <button
          type="button"
          aria-label={open ? t('quick.close') : t('quick.open')}
          aria-expanded={open}
          aria-controls="quick-actions"
          onClick={() => setOpen((value) => !value)}
          className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full border-0 bg-wine text-ivory shadow-lg"
        >
          <span
            className={
              open
                ? 'inline-flex rotate-45 transition-transform'
                : 'inline-flex transition-transform'
            }
          >
            <PlusIcon />
          </span>
        </button>
      </div>
      {scanning && (
        <QrScanner
          onClose={closeScanner}
          onWork={(id) => navigate(worksPath(`/works/${id}`, lab))}
        />
      )}
    </div>
  );
}
