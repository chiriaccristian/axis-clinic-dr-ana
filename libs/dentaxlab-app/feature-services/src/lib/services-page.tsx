import {
  authApi,
  servicesApi,
  useSession,
} from '@org/dentaxlab-app-data-access-auth';
import { errorText, t } from '@org/dentaxlab-app-util-i18n';
import type { CatalogService, SessionUser, Tenant } from '@org/models';
import { Button, Form, SelectField } from '@org/ui';
import { useCallback, useState, type FormEvent } from 'react';
import { EditServiceDialog } from './edit-service-dialog';
import { Notice, Panel } from './panel';
import { PriceListImport } from './price-list-import';
import { readServiceForm, ServiceFields } from './service-fields';
import { ServicesList } from './services-list';
import { errorCode, useAsync } from './use-async';

/**
 * The laboratory's services and prices. Managers edit their own catalog,
 * technicians read it, a super admin picks the laboratory first.
 */
export function ServicesPage() {
  const { state } = useSession();
  if (state.status !== 'authenticated') return null;
  return state.user.role === 'super_admin' ? (
    <SuperAdminServices actor={state.user} />
  ) : (
    <Catalog actor={state.user} />
  );
}

function PageTitle() {
  return (
    <div>
      <h1 className="font-serif text-[28px] text-wine sm:text-[36px]">
        {t('services.title')}
      </h1>
      <p className="mt-1 text-[14px] text-muted">{t('services.intro')}</p>
    </div>
  );
}

function SuperAdminServices({ actor }: { actor: SessionUser }) {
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
        <Catalog key={tenantId} actor={actor} tenantId={tenantId} embedded />
      )}
    </div>
  );
}

function Catalog({
  actor,
  tenantId,
  embedded = false,
}: {
  actor: SessionUser;
  tenantId?: string;
  /** True when the page title is already shown above. */
  embedded?: boolean;
}) {
  const canEdit = actor.role !== 'technician';
  const load = useCallback(
    () => servicesApi.list({ tenantId, includeInactive: canEdit }),
    [tenantId, canEdit],
  );
  const [data, reload] = useAsync(load);
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<CatalogService | null>(null);

  const visible =
    data.status === 'ready'
      ? data.data.filter((service) => showInactive || service.active)
      : [];
  const inactiveCount =
    data.status === 'ready' ? data.data.filter((s) => !s.active).length : 0;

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
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-[14px] text-muted">
              <span>{t('services.count', { count: visible.length })}</span>
              {inactiveCount > 0 && (
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showInactive}
                    onChange={(event) => setShowInactive(event.target.checked)}
                    className="h-5 w-5 accent-wine"
                  />
                  {t('services.showInactive')}
                </label>
              )}
            </div>
            <ServicesList
              services={visible}
              onEdit={canEdit ? setEditing : undefined}
            />
          </section>
          {canEdit && (
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
              <AddServiceForm tenantId={tenantId} onAdded={reload} />
              <PriceListImport
                catalog={data.data}
                tenantId={tenantId}
                onImported={reload}
              />
            </div>
          )}
        </>
      )}
      {editing && (
        <EditServiceDialog
          service={editing}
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

function AddServiceForm({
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
    const read = readServiceForm(new FormData(formElement));
    if (!read.ok) {
      setError(t('services.form.invalidPrice'));
      return;
    }
    setSubmitting(true);
    try {
      await servicesApi.create(read.input, tenantId);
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
    <Panel title={t('services.add.title')}>
      <Form onSubmit={onSubmit}>
        <ServiceFields />
        <Button type="submit" variant="submit" disabled={submitting}>
          {submitting ? t('services.form.saving') : t('services.form.submit')}
        </Button>
      </Form>
      {error && <Notice tone="error">{error}</Notice>}
      {added && <Notice>{t('services.added')}</Notice>}
    </Panel>
  );
}
