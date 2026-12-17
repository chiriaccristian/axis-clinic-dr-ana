import { servicesApi } from '@org/dentaxlab-app-data-access-auth';
import { errorText, t } from '@org/dentaxlab-app-util-i18n';
import type { CatalogService } from '@org/models';
import { Button, Modal } from '@org/ui';
import { useState, type FormEvent } from 'react';
import { Notice } from './panel';
import { readServiceForm, ServiceFields } from './service-fields';
import { errorCode } from './use-async';

/** Edits a service, or takes it out of the catalog (and back). */
export function EditServiceDialog({
  service,
  tenantId,
  onClose,
  onSaved,
}: {
  service: CatalogService;
  tenantId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (patch: Parameters<typeof servicesApi.update>[1]) => {
    setError(null);
    setBusy(true);
    try {
      await servicesApi.update(service.id, patch, tenantId);
      onSaved();
    } catch (err) {
      setError(errorText(errorCode(err)));
      setBusy(false);
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const read = readServiceForm(new FormData(event.currentTarget));
    if (!read.ok) {
      setError(t('services.form.invalidPrice'));
      return;
    }
    void save(read.input);
  };

  return (
    <Modal
      label={t('services.editTitle')}
      onClose={busy ? () => undefined : onClose}
      closeLabel={t('confirm.close')}
      className="p-6! pt-10! sm:p-10!"
    >
      <h2 className="pr-6 font-serif text-[26px] leading-tight sm:text-[28px]">
        {t('services.editTitle')}
      </h2>
      <form onSubmit={onSubmit} className="mt-6 grid gap-4">
        <ServiceFields service={service} />
        {error && <Notice tone="error">{error}</Notice>}
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:justify-between">
          <button
            type="button"
            disabled={busy}
            onClick={() => void save({ active: !service.active })}
            className="min-h-[48px] cursor-pointer border border-line bg-transparent px-5 text-[14px] text-wine sm:min-h-[44px] sm:text-[13px]"
          >
            {service.active
              ? t('services.form.deactivate')
              : t('services.form.activate')}
          </button>
          <Button
            type="submit"
            variant="nav"
            disabled={busy}
            className="min-h-[48px] sm:min-h-[44px]"
          >
            {busy ? t('services.form.saving') : t('services.form.save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
