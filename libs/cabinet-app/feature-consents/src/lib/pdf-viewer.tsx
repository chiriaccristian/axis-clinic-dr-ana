import { consentsApi, type ConsentPdfPart } from '@org/cabinet-app-data-access';
import { t } from '@org/cabinet-app-util-i18n';
import { useEffect, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

export type PdfPart = ConsentPdfPart;

const TITLE = {
  consent: 'consents.viewer.consent',
  post: 'consents.viewer.post',
  recommendations: 'consents.viewer.recommendations',
} as const;

/**
 * A signed PDF shown inside the app, under a bar with "Închide".
 * Opening the file in a new tab left the doctor stuck when the app runs
 * from the home screen (no browser bar, so no way back): the file now
 * stays on the app's page and Închide always returns (bug, 2026-12-28).
 */
export function PdfViewer({
  id,
  part = 'consent',
  onClose,
}: {
  id: string;
  part?: PdfPart;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const url = consentsApi.pdfUrl(id, part);
  const title = t(TITLE[part]);

  useEffect(() => {
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex flex-col bg-white text-ink"
    >
      <header className="flex items-center gap-3 border-b border-line bg-ivory px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button
          ref={close}
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-wine px-6 font-semibold text-ivory"
        >
          {t('consents.viewer.close')}
        </button>
        <p className="min-w-0 flex-1 truncate font-medium">{title}</p>
        <a
          href={url}
          download
          className="inline-flex min-h-[48px] items-center text-wine underline"
        >
          {t('consents.viewer.download')}
        </a>
      </header>
      <iframe title={title} src={url} className="w-full flex-1 border-0" />
    </div>
  );
}

/**
 * Route /consents/:id/pdf (?part=post|recommendations), opened from the patient's
 * record. Închide goes back where the doctor came from, or to the
 * form when the page was opened on its own.
 */
export function ConsentPdfPage() {
  const { id = '' } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const asked = search.get('part');
  const part: PdfPart =
    asked === 'post' || asked === 'recommendations' ? asked : 'consent';
  const onClose = () => {
    const state: unknown = window.history.state;
    const idx =
      typeof state === 'object' && state !== null && 'idx' in state
        ? state.idx
        : 0;
    if (typeof idx === 'number' && idx > 0) navigate(-1);
    else navigate(`/consents/${id}`, { replace: true });
  };
  return <PdfViewer id={id} part={part} onClose={onClose} />;
}
