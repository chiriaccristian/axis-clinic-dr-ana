import { authApi, useSession, worksApi } from '@org/crm-data-access-auth';
import { errorText, formatPrice, t } from '@org/crm-util-i18n';
import {
  PAYMENT_STATUSES,
  WORK_STATUSES,
  doctorNameKey,
  shiftMonth,
  summarizeWorks,
  type LabWork,
  type SessionUser,
  type Tenant,
} from '@org/models';
import { SelectField, TextField } from '@org/ui';
import { useCallback, useMemo, useState } from 'react';
import { Notice } from './panel';
import { useAsync } from './use-async';
import { WorkEditor, WorkView } from './work-editor';
import { formatMonth, todayIso } from './work-format';
import { WorksList } from './works-list';

/**
 * The monthly work register. Managers record and edit works, technicians
 * read them and change their stage, a super admin picks the laboratory first.
 */
export function WorksPage() {
  const { state } = useSession();
  if (state.status !== 'authenticated') return null;
  return state.user.role === 'super_admin' ? (
    <SuperAdminWorks actor={state.user} />
  ) : (
    <Register actor={state.user} />
  );
}

function PageTitle() {
  return (
    <div>
      <h1 className="font-serif text-[28px] text-wine sm:text-[36px]">
        {t('works.title')}
      </h1>
      <p className="mt-1 text-[14px] text-muted">{t('works.intro')}</p>
    </div>
  );
}

function SuperAdminWorks({ actor }: { actor: SessionUser }) {
  const loadTenants = useCallback(() => authApi.listTenants(), []);
  const [tenants] = useAsync<Tenant[]>(loadTenants);
  const [tenantId, setTenantId] = useState('');

  return (
    <div className="grid gap-4 sm:gap-6">
      <PageTitle />
      {tenants.status === 'loading' && (
        <p role="status" className="text-muted">
          {t('app.loading')}
        </p>
      )}
      {tenants.status === 'error' && (
        <Notice tone="error">{errorText(tenants.code)}</Notice>
      )}
      {tenants.status === 'ready' &&
        (tenants.data.length === 0 ? (
          <p className="text-muted">{t('services.noTenants')}</p>
        ) : (
          <div className="max-w-[420px]">
            <SelectField
              label={t('services.tenant')}
              value={tenantId}
              onChange={(event) => setTenantId(event.target.value)}
            >
              <option value="" disabled>
                {t('services.tenantPlaceholder')}
              </option>
              {tenants.data.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.name}
                </option>
              ))}
            </SelectField>
          </div>
        ))}
      {tenantId && (
        <Register key={tenantId} actor={actor} tenantId={tenantId} embedded />
      )}
    </div>
  );
}

/** The list and the form are long on phones: start each at the top. */
function scrollToTop() {
  document.documentElement.scrollTop = 0;
}

type View =
  { kind: 'list' } | { kind: 'new' } | { kind: 'open'; work: LabWork };

function Register({
  actor,
  tenantId,
  embedded = false,
}: {
  actor: SessionUser;
  tenantId?: string;
  embedded?: boolean;
}) {
  const canEdit = actor.role !== 'technician';
  const today = useMemo(() => todayIso(), []);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [view, setView] = useState<View>({ kind: 'list' });
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    () => worksApi.listMonth(month, tenantId),
    [month, tenantId],
  );
  const [data, reload] = useAsync(load);

  const backToList = (message: string | null = null) => {
    setNotice(message);
    setView({ kind: 'list' });
    reload();
    scrollToTop();
  };

  if (view.kind === 'new')
    return (
      <WorkEditor
        work={null}
        tenantId={tenantId}
        today={today}
        onBack={() => setView({ kind: 'list' })}
        onSaved={(work) => {
          setMonth(work.receivedOn.slice(0, 7));
          backToList(t('works.form.saved'));
        }}
        onDeleted={() => backToList()}
      />
    );
  if (view.kind === 'open')
    return canEdit ? (
      <WorkEditor
        work={view.work}
        tenantId={tenantId}
        today={today}
        onBack={() => setView({ kind: 'list' })}
        onSaved={() => backToList(t('works.form.saved'))}
        onDeleted={() => backToList()}
      />
    ) : (
      <WorkView
        work={view.work}
        tenantId={tenantId}
        onBack={() => backToList()}
        onChanged={(work) => setView({ kind: 'open', work })}
      />
    );

  return (
    <div className="grid gap-4 sm:gap-6">
      {!embedded && <PageTitle />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={t('works.prevMonth')}
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
            className="h-[44px] w-[44px] cursor-pointer border border-line bg-ivory text-[20px] text-wine"
          >
            ‹
          </button>
          <h2
            aria-live="polite"
            className="min-w-[170px] text-center font-serif text-[22px] text-wine"
          >
            {formatMonth(month)}
          </h2>
          <button
            type="button"
            aria-label={t('works.nextMonth')}
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            className="h-[44px] w-[44px] cursor-pointer border border-line bg-ivory text-[20px] text-wine"
          >
            ›
          </button>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setView({ kind: 'new' });
              scrollToTop();
            }}
            className="min-h-[48px] w-full cursor-pointer bg-wine px-5 text-[15px] text-ivory sm:w-auto sm:min-h-[44px]"
          >
            + {t('works.new')}
          </button>
        )}
      </div>
      {notice && <Notice>{notice}</Notice>}
      {data.status === 'loading' && (
        <p role="status" className="text-muted">
          {t('app.loading')}
        </p>
      )}
      {data.status === 'error' && (
        <Notice tone="error">{errorText(data.code)}</Notice>
      )}
      {data.status === 'ready' && (
        <MonthWorks
          works={data.data}
          today={today}
          onOpen={(work) => {
            setNotice(null);
            setView({ kind: 'open', work });
            scrollToTop();
          }}
        />
      )}
    </div>
  );
}

function MonthWorks({
  works,
  today,
  onOpen,
}: {
  works: LabWork[];
  today: string;
  onOpen: (work: LabWork) => void;
}) {
  const [query, setQuery] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [status, setStatus] = useState('');
  const [payment, setPayment] = useState('');

  const doctors = useMemo(() => {
    const byId = new Map(works.map((w) => [w.doctorId, w.doctorName]));
    return [...byId.entries()].sort((a, b) => a[1].localeCompare(b[1], 'ro'));
  }, [works]);

  const visible = useMemo(() => {
    const needle = doctorNameKey(query);
    return works.filter(
      (work) =>
        (!doctorId || work.doctorId === doctorId) &&
        (!status || work.status === status) &&
        (!payment || work.paymentStatus === payment) &&
        (needle === '' ||
          doctorNameKey(
            `${work.patientName ?? ''} ${work.doctorName}`,
          ).includes(needle)),
    );
  }, [works, query, doctorId, status, payment]);
  const filtered = visible.length !== works.length;
  const summary = summarizeWorks(visible);

  if (works.length === 0)
    return (
      <section className="border border-line bg-ivory p-4 sm:p-6">
        <p className="text-muted">{t('works.empty')}</p>
      </section>
    );

  const tiles: Array<[string, string, boolean]> = [
    [t('works.summary.count'), String(summary.count), false],
    [t('works.summary.total'), formatPrice(summary.totalBani), false],
    [t('works.summary.paid'), formatPrice(summary.paidBani), false],
    [t('works.summary.unpaid'), formatPrice(summary.unpaidBani), true],
  ];

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map(([label, value, strong]) => (
          <div key={label} className="border border-line bg-ivory p-3 sm:p-4">
            <dt className="text-[11px] tracking-[0.1em] text-muted uppercase">
              {label}
            </dt>
            <dd
              className={`mt-1 font-serif text-[20px] leading-tight sm:text-[24px] ${strong ? 'text-wine' : ''}`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <section className="border border-line bg-ivory p-4 sm:p-6">
        <div className="mb-4 grid gap-3 sm:grid-cols-4 sm:items-end">
          <TextField
            label={t('works.search')}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
          />
          <SelectField
            label={t('works.filter.doctor')}
            value={doctorId}
            onChange={(event) => setDoctorId(event.target.value)}
          >
            <option value="">{t('works.filter.all')}</option>
            {doctors.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
          <div className="grid grid-cols-2 gap-3 sm:contents">
            <SelectField
              label={t('works.filter.status')}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">{t('works.filter.all')}</option>
              {WORK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`works.status.${s}`)}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={t('works.filter.payment')}
              value={payment}
              onChange={(event) => setPayment(event.target.value)}
            >
              <option value="">{t('works.filter.all')}</option>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`works.payment.${s}`)}
                </option>
              ))}
            </SelectField>
          </div>
        </div>
        {filtered && (
          <p className="mb-3 text-[12px] text-muted">
            {t('works.summary.filtered')}
          </p>
        )}
        {visible.length === 0 ? (
          <p className="text-muted">{t('works.noMatch')}</p>
        ) : (
          <WorksList works={visible} today={today} onOpen={onOpen} />
        )}
      </section>
    </>
  );
}
