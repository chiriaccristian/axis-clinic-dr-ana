import { authApi } from '@org/dentaxlab-app-data-access-auth';
import { errorText, formatDateTime, t } from '@org/dentaxlab-app-util-i18n';
import type { Tenant } from '@org/models';
import { Button, Form, TextField } from '@org/ui';
import { useState, type FormEvent } from 'react';
import { Notice, Panel } from './panel';
import { errorCode } from './use-async';

export function TenantsPanel({
  tenants,
  onCreated,
  onRename,
  onDelete,
}: {
  tenants: Tenant[];
  onCreated: () => void;
  onRename: (tenant: Tenant) => void;
  onDelete: (tenant: Tenant) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError(null);
    setSubmitting(true);
    try {
      await authApi.createTenant(String(new FormData(formElement).get('name')));
      formElement.reset();
      onCreated();
    } catch (err) {
      setError(errorText(errorCode(err)));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Panel title={t('tenants.title')}>
      {tenants.length === 0 ? (
        <p className="mt-4 text-muted">{t('tenants.empty')}</p>
      ) : (
        <ul className="mt-4 grid gap-2 text-[14px]">
          {tenants.map((tenant) => (
            <li
              key={tenant.id}
              className="flex items-center justify-between gap-4 border-b border-line pb-2"
            >
              <span className="min-w-0">
                <span className="block break-words">{tenant.name}</span>
                <span className="block text-[12px] text-muted sm:text-[13px]">
                  {t('tenants.created')} {formatDateTime(tenant.createdAt)}
                </span>
              </span>
              <span className="flex shrink-0 gap-2 sm:gap-4">
                <button
                  type="button"
                  onClick={() => onRename(tenant)}
                  aria-label={t('tenants.renameLabel', { name: tenant.name })}
                  className="min-h-[44px] shrink-0 cursor-pointer border border-line bg-transparent px-4 text-[14px] text-wine sm:min-h-0 sm:border-0 sm:px-0 sm:text-[13px] sm:underline"
                >
                  {t('tenants.rename')}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(tenant)}
                  aria-label={t('tenants.deleteLabel', { name: tenant.name })}
                  className="min-h-[44px] shrink-0 cursor-pointer border border-wine bg-transparent px-4 text-[14px] text-wine sm:min-h-0 sm:border-0 sm:px-0 sm:text-[13px] sm:underline"
                >
                  {t('tenants.delete')}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Form onSubmit={onSubmit}>
        <TextField
          label={t('tenants.name')}
          name="name"
          autoComplete="off"
          required
        />
        <Button type="submit" variant="submit" disabled={submitting}>
          {t('tenants.submit')}
        </Button>
      </Form>
      {error && <Notice tone="error">{error}</Notice>}
    </Panel>
  );
}
