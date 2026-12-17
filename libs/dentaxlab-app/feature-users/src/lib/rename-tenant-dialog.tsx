import { authApi } from '@org/dentaxlab-app-data-access-auth';
import { errorText, t } from '@org/dentaxlab-app-util-i18n';
import type { Tenant } from '@org/models';
import { Button, Modal, TextField } from '@org/ui';
import { useState, type FormEvent } from 'react';
import { Notice } from './panel';
import { errorCode } from './use-async';

/** Changes a laboratory's name; its people and data stay as they are. */
export function RenameTenantDialog({
  tenant,
  onCancel,
  onDone,
}: {
  tenant: Tenant;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name') ?? '');
    setError(null);
    setBusy(true);
    try {
      await authApi.renameTenant(tenant.id, name);
      onDone();
    } catch (err) {
      setError(errorText(errorCode(err)));
      setBusy(false);
    }
  };

  return (
    <Modal
      label={t('tenants.renameTitle')}
      onClose={busy ? () => undefined : onCancel}
      closeLabel={t('confirm.close')}
      className="p-6! pt-10! sm:p-10!"
    >
      <h2 className="pr-6 font-serif text-[26px] leading-tight sm:text-[28px]">
        {t('tenants.renameTitle')}
      </h2>
      <form onSubmit={onSubmit} className="mt-6 grid gap-4">
        <TextField
          label={t('tenants.name')}
          name="name"
          defaultValue={tenant.name}
          autoComplete="off"
          required
        />
        {error && <Notice tone="error">{error}</Notice>}
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[48px] cursor-pointer border border-line bg-transparent px-5 text-[14px] text-wine sm:min-h-[44px] sm:text-[13px]"
          >
            {t('confirm.cancel')}
          </button>
          <Button
            type="submit"
            variant="nav"
            disabled={busy}
            className="min-h-[48px] sm:min-h-[44px]"
          >
            {busy ? t('tenants.renameSaving') : t('tenants.renameSave')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
