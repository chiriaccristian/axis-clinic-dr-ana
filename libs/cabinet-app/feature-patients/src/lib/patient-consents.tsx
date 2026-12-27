import { consentsApi } from '@org/cabinet-app-data-access';
import { formatShortDate, t } from '@org/cabinet-app-util-i18n';
import type {
  ConsentDocumentSummary,
  ConsentTemplate,
} from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { codeOf, ErrorNote, inputClass, primaryButton } from './shared';

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | {
      status: 'ready';
      documents: ConsentDocumentSummary[];
      templates: ConsentTemplate[];
    };

const STATUS = {
  draft: 'consents.status.draft',
  signed: 'consents.status.signed',
  refused: 'consents.status.refused',
  completed: 'consents.status.completed',
} as const;

/** The patient's consent forms, and a new one started on the tablet. */
export function PatientConsents({ patientId }: { patientId: string }) {
  const navigate = useNavigate();
  const [state, setState] = useState<Load>({ status: 'loading' });
  const [templateId, setTemplateId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([consentsApi.forPatient(patientId), consentsApi.templates()])
      .then(([documents, all]) => {
        if (!live) return;
        const templates = all.filter((x) => x.active);
        setState({ status: 'ready', documents, templates });
        setTemplateId(templates[0]?.id ?? '');
      })
      .catch(
        (err: unknown) =>
          live && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      live = false;
    };
  }, [patientId]);

  function start() {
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
    <section className="mt-8" aria-labelledby="consents-title">
      <h2 id="consents-title" className="font-serif text-[24px] text-wine">
        {t('consents.title')}
      </h2>
      {state.status === 'loading' && (
        <p className="mt-3 text-muted">{t('patients.loading')}</p>
      )}
      {state.status === 'error' && <ErrorNote code={state.code} />}
      {state.status === 'ready' && (
        <>
          <DocumentList
            label={t('consents.title')}
            empty={t('consents.empty')}
            items={state.documents.map((doc) => ({
              doc,
              status: t(STATUS[doc.status]),
              pdf: doc.status === 'draft' ? null : consentsApi.pdfUrl(doc.id),
            }))}
          />
          {state.templates.length === 0 ? (
            <p className="mt-3 text-muted">{t('consents.noTemplates')}</p>
          ) : (
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="block min-w-[220px] flex-1 text-[15px] font-medium text-ink">
                {t('consents.template')}
                <select
                  className={inputClass}
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                >
                  {state.templates.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className={primaryButton}
                disabled={busy}
                onClick={start}
              >
                {t('consents.start')}
              </button>
            </div>
          )}
          <ErrorNote code={error} />
        </>
      )}
      {state.status === 'ready' && (
        <>
          <h2 className="mt-8 font-serif text-[24px] text-wine">
            {t('consents.postTitle')}
          </h2>
          <DocumentList
            label={t('consents.postTitle')}
            empty={t('consents.postEmpty')}
            items={state.documents
              .filter((d) => d.status === 'signed' || d.status === 'completed')
              .map((doc) => ({
                doc,
                status: t(
                  doc.status === 'completed'
                    ? 'consents.post.done'
                    : 'consents.post.pending',
                ),
                pdf:
                  doc.status === 'completed'
                    ? consentsApi.pdfUrl(doc.id, 'post')
                    : null,
                resume: doc.status === 'signed',
              }))}
          />
        </>
      )}
    </section>
  );
}

/** Forms of one kind, each with its status, its PDF and a way in. */
function DocumentList({
  label,
  empty,
  items,
}: {
  label: string;
  empty: string;
  items: {
    doc: ConsentDocumentSummary;
    status: string;
    pdf: string | null;
    /** A post sheet still to fill: the link says Continuă. */
    resume?: boolean;
  }[];
}) {
  if (items.length === 0) return <p className="mt-3 text-muted">{empty}</p>;
  return (
    <ul className="mt-3 space-y-2" aria-label={label}>
      {items.map(({ doc, status, pdf, resume }) => (
        <li
          key={doc.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-3"
        >
          <div>
            <p className="font-medium text-ink">{doc.templateName}</p>
            <p className="text-[14px] text-muted">
              {status} ·{' '}
              {t('consents.startedOn', {
                date: formatShortDate(doc.createdAt),
              })}
            </p>
          </div>
          <div className="flex gap-3">
            {pdf && (
              <a
                href={pdf}
                target="_blank"
                rel="noreferrer"
                aria-label={t('consents.pdfItem', { name: doc.templateName })}
                className="inline-flex min-h-[44px] items-center text-wine underline"
              >
                {t('consents.pdf')}
              </a>
            )}
            <Link
              to={`/consents/${doc.id}`}
              aria-label={t(
                resume ? 'consents.continueItem' : 'consents.openItem',
                {
                  name: doc.templateName,
                },
              )}
              className="inline-flex min-h-[44px] items-center text-wine underline"
            >
              {t(resume ? 'consents.continue' : 'consents.open')}
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
