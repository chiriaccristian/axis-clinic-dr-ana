import {
  authApi,
  doctorsApi,
  useSession,
} from '@org/dentaxlab-app-data-access-auth';
import { errorText, t } from '@org/dentaxlab-app-util-i18n';
import {
  doctorNameKey,
  type LabDoctor,
  type SessionUser,
  type Tenant,
} from '@org/models';
import { Button, Form, SelectField, TextField } from '@org/ui';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { DoctorFields, readDoctorForm } from './doctor-fields';
import { DoctorListImport } from './doctor-list-import';
import { DoctorsList } from './doctors-list';
import { EditDoctorDialog } from './edit-doctor-dialog';
import { Notice, Panel } from './panel';
import { errorCode, useAsync } from './use-async';

/**
 * The laboratory's clients. Managers edit the list, technicians read it,
 * a super admin picks the laboratory first.
 */
export function DoctorsPage() {
  const { state } = useSession();
  if (state.status !== 'authenticated') return null;
  return state.user.role === 'super_admin' ? (
    <SuperAdminDoctors actor={state.user} />
  ) : (
    <Directory actor={state.user} />
  );
}

function PageTitle() {
  return (
    <div>
      <h1 className="font-serif text-[28px] text-wine sm:text-[36px]">
        {t('doctors.title')}
      </h1>
      <p className="mt-1 text-[14px] text-muted">{t('doctors.intro')}</p>
    </div>
  );
}

function SuperAdminDoctors({ actor }: { actor: SessionUser }) {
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
        <Directory key={tenantId} actor={actor} tenantId={tenantId} embedded />
      )}
    </div>
  );
}

function Directory({
  actor,
  tenantId,
  embedded = false,
}: {
  actor: SessionUser;
  tenantId?: string;
  embedded?: boolean;
}) {
  const canEdit = actor.role !== 'technician';
  const load = useCallback(
    () => doctorsApi.list({ tenantId, includeInactive: canEdit }),
    [tenantId, canEdit],
  );
  const [data, reload] = useAsync(load);
  const [query, setQuery] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<LabDoctor | null>(null);

  const all = useMemo(() => (data.status === 'ready' ? data.data : []), [data]);
  const visible = useMemo(() => {
    const needle = doctorNameKey(query);
    return all.filter(
      (doctor) =>
        (showInactive || doctor.active) &&
        (needle === '' ||
          doctorNameKey(
            [doctor.name, doctor.clinic, doctor.city].filter(Boolean).join(' '),
          ).includes(needle)),
    );
  }, [all, query, showInactive]);
  const inactiveCount = all.filter((d) => !d.active).length;

  return (
    <div className="grid gap-4 sm:gap-6">
      {!embedded && <PageTitle />}
      {data.status === 'loading' && (
        <p role="status" className="text-muted">
          {t('app.loading')}
        </p>
      )}
      {data.status === 'error' && (
        <Notice tone="error">{errorText(data.code)}</Notice>
      )}
      {data.status === 'ready' && (
        <>
          <section className="border border-line bg-ivory p-4 sm:p-6">
            {all.length === 0 ? (
              <p className="text-muted">{t('doctors.empty')}</p>
            ) : (
              <>
                <div className="mb-4 grid gap-3 sm:flex sm:items-end sm:justify-between">
                  <div className="sm:w-[360px]">
                    <TextField
                      label={t('doctors.search')}
                      type="search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      autoComplete="off"
                      className="block w-full border-0 border-b border-line bg-transparent py-[9px] text-[16px] text-wine outline-0"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 text-[14px] text-muted">
                    <span>{t('doctors.count', { count: visible.length })}</span>
                    {inactiveCount > 0 && (
                      <label className="flex min-h-[44px] cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={showInactive}
                          onChange={(event) =>
                            setShowInactive(event.target.checked)
                          }
                          className="h-5 w-5 accent-wine"
                        />
                        {t('doctors.showInactive')}
                      </label>
                    )}
                  </div>
                </div>
                {visible.length === 0 ? (
                  <p className="text-muted">{t('doctors.noMatch')}</p>
                ) : (
                  <DoctorsList
                    doctors={visible}
                    onEdit={canEdit ? setEditing : undefined}
                  />
                )}
              </>
            )}
          </section>
          {canEdit && (
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
              <AddDoctorForm tenantId={tenantId} onAdded={reload} />
              <DoctorListImport
                doctors={all}
                tenantId={tenantId}
                onImported={reload}
              />
            </div>
          )}
        </>
      )}
      {editing && (
        <EditDoctorDialog
          doctor={editing}
          tenantId={tenantId}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function AddDoctorForm({
  tenantId,
  onAdded,
}: {
  tenantId?: string;
  onAdded: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError(null);
    setAdded(false);
    setSubmitting(true);
    try {
      await doctorsApi.create(
        readDoctorForm(new FormData(formElement)),
        tenantId,
      );
      formElement.reset();
      setAdded(true);
      onAdded();
    } catch (err) {
      setError(errorText(errorCode(err)));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Panel title={t('doctors.add.title')}>
      <Form onSubmit={onSubmit}>
        <DoctorFields />
        <Button type="submit" variant="submit" disabled={submitting}>
          {submitting ? t('doctors.form.saving') : t('doctors.form.submit')}
        </Button>
      </Form>
      {error && <Notice tone="error">{error}</Notice>}
      {added && <Notice>{t('doctors.added')}</Notice>}
    </Panel>
  );
}
