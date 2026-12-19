import { useSession, worksApi } from '@org/dentaxlab-app-data-access-auth';
import { errorText, t } from '@org/dentaxlab-app-util-i18n';
import type { LabWork, SessionUser } from '@org/models';
import { useCallback, useMemo, useState } from 'react';
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { Notice } from './panel';
import { useAsync } from './use-async';
import { Heading, WorkDetails, WorkEditor, smallButton } from './work-editor';
import { todayIso } from './work-format';
import { WorkFiles } from './work-files';
import { WorkLabel } from './work-label';
import { worksPath } from './work-paths';

/** Who is looking and which laboratory the page works on. */
function useScope(): { actor: SessionUser; tenantId?: string } | null {
  const { state } = useSession();
  const [params] = useSearchParams();
  if (state.status !== 'authenticated') return null;
  const actor = state.user;
  return {
    actor,
    tenantId:
      actor.role === 'super_admin'
        ? (params.get('lab') ?? undefined)
        : undefined,
  };
}

function listPath(work: LabWork | null, tenantId?: string): string {
  const base = worksPath('/', tenantId);
  if (!work) return base;
  const month = `month=${work.receivedOn.slice(0, 7)}`;
  return base.includes('?') ? `${base}&${month}` : `${base}?${month}`;
}

/**
 * `/works/new`: anyone of the laboratory records a work (technicians at
 * catalog prices), then lands on its label.
 */
export function NewWorkPage() {
  const scope = useScope();
  const navigate = useNavigate();
  const today = useMemo(() => todayIso(), []);
  if (!scope) return null;
  const { actor, tenantId } = scope;
  if (actor.role === 'super_admin' && !tenantId)
    return <Notice tone="error">{errorText('tenant_required')}</Notice>;
  return (
    <WorkEditor
      work={null}
      actor={actor}
      tenantId={tenantId}
      today={today}
      onBack={() => navigate(worksPath('/', tenantId))}
      onSaved={(work) =>
        navigate(worksPath(`/works/${work.id}`, tenantId), {
          state: { saved: true },
        })
      }
      onDeleted={() => navigate(worksPath('/', tenantId))}
    />
  );
}

/** Loads the work named in the URL. */
function useWork(tenantId?: string) {
  const { id = '' } = useParams();
  const load = useCallback(() => worksApi.get(id, tenantId), [id, tenantId]);
  return useAsync(load);
}

/**
 * `/works/:id`: what a phone opens after scanning a label. Details, stage
 * buttons, and the label itself, ready to print.
 */
export function WorkDetailPage() {
  const scope = useScope();
  if (!scope) return null;
  if (scope.actor.role === 'super_admin' && !scope.tenantId)
    return <Notice tone="error">{errorText('tenant_required')}</Notice>;
  return <WorkDetail actor={scope.actor} tenantId={scope.tenantId} />;
}

function WorkDetail({
  actor,
  tenantId,
}: {
  actor: SessionUser;
  tenantId?: string;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const justSaved =
    typeof location.state === 'object' &&
    location.state !== null &&
    'saved' in location.state;
  const [data] = useWork(tenantId);
  const [changed, setChanged] = useState<LabWork | null>(null);

  if (data.status === 'loading')
    return (
      <p role="status" className="text-muted">
        {t('app.loading')}
      </p>
    );
  if (data.status === 'error')
    return (
      <div className="grid gap-4">
        <Notice tone="error">{errorText(data.code)}</Notice>
        <button
          type="button"
          onClick={() => navigate(worksPath('/', tenantId))}
          className={smallButton}
        >
          ← {t('works.form.back')}
        </button>
      </div>
    );

  const work = changed ?? data.data;
  return (
    <div className="grid gap-4 sm:gap-6">
      <Heading
        title={t('works.form.viewTitle')}
        onBack={() => navigate(listPath(work, tenantId))}
      />
      {justSaved && <Notice>{t('works.qr.saved')}</Notice>}
      <section className="grid gap-4 border border-line bg-ivory p-4 sm:grid-cols-[auto_1fr] sm:items-start sm:gap-6 sm:p-6">
        <WorkLabel work={work} labName={actor.tenantName} />
        <div className="grid gap-3">
          <p className="text-[14px] text-muted">{t('works.qr.hint')}</p>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[48px] cursor-pointer bg-wine px-5 text-[15px] text-ivory sm:min-h-[44px] sm:justify-self-start"
          >
            {t('works.qr.print')}
          </button>
        </div>
      </section>
      <WorkDetails
        work={work}
        actor={actor}
        tenantId={tenantId}
        onChanged={setChanged}
      />
      <WorkFiles workId={work.id} tenantId={tenantId} />
      {actor.role !== 'technician' && (
        <button
          type="button"
          onClick={() =>
            navigate(worksPath(`/works/${work.id}/edit`, tenantId))
          }
          className={`${smallButton} sm:justify-self-start`}
        >
          {t('works.form.editTitle')}
        </button>
      )}
    </div>
  );
}

/** `/works/:id/edit`: managers change any field of a work. */
export function EditWorkPage() {
  const scope = useScope();
  if (!scope) return null;
  if (scope.actor.role === 'technician')
    return <Notice tone="error">{errorText('forbidden')}</Notice>;
  if (scope.actor.role === 'super_admin' && !scope.tenantId)
    return <Notice tone="error">{errorText('tenant_required')}</Notice>;
  return <EditWork actor={scope.actor} tenantId={scope.tenantId} />;
}

function EditWork({
  actor,
  tenantId,
}: {
  actor: SessionUser;
  tenantId?: string;
}) {
  const navigate = useNavigate();
  const today = useMemo(() => todayIso(), []);
  const [data] = useWork(tenantId);
  if (data.status === 'loading')
    return (
      <p role="status" className="text-muted">
        {t('app.loading')}
      </p>
    );
  if (data.status === 'error')
    return <Notice tone="error">{errorText(data.code)}</Notice>;
  const work = data.data;
  const detail = worksPath(`/works/${work.id}`, tenantId);
  return (
    <WorkEditor
      work={work}
      actor={actor}
      tenantId={tenantId}
      today={today}
      onBack={() => navigate(detail)}
      onSaved={() => navigate(detail, { state: { saved: true } })}
      onDeleted={() => navigate(listPath(work, tenantId))}
    />
  );
}
