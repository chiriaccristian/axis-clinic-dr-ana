import { doctorsApi } from '@org/dentaxlab-app-data-access-auth';
import { errorText, t } from '@org/dentaxlab-app-util-i18n';
import type { LabDoctor } from '@org/models';
import { Button, Modal } from '@org/ui';
import { useState, type FormEvent } from 'react';
import { Notice } from './panel';
import { DoctorFields, readDoctorForm } from './doctor-fields';
import { errorCode } from './use-async';

/** Edits a doctor, or marks them inactive (and back). */
export function EditDoctorDialog({
  doctor,
  tenantId,
  onClose,
  onSaved,
}: {
  doctor: LabDoctor;
  tenantId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (patch: Parameters<typeof doctorsApi.update>[1]) => {
    setError(null);
    setBusy(true);
    try {
      await doctorsApi.update(doctor.id, patch, tenantId);
      onSaved();
    } catch (err) {
      setError(errorText(errorCode(err)));
      setBusy(false);
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save(readDoctorForm(new FormData(event.currentTarget)));
  };

  return (
    <Modal
      label={t('doctors.editTitle')}
      onClose={busy ? () => undefined : onClose}
      closeLabel={t('confirm.close')}
      className="p-6! pt-10! sm:p-10!"
    >
      <h2 className="pr-6 font-serif text-[26px] leading-tight sm:text-[28px]">
        {t('doctors.editTitle')}
      </h2>
      <form onSubmit={onSubmit} className="mt-6 grid gap-4">
        <DoctorFields doctor={doctor} />
        {error && <Notice tone="error">{error}</Notice>}
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:justify-between">
          <button
            type="button"
            disabled={busy}
            onClick={() => void save({ active: !doctor.active })}
            className="min-h-[48px] cursor-pointer border border-line bg-transparent px-5 text-[14px] text-wine sm:min-h-[44px] sm:text-[13px]"
          >
            {doctor.active
              ? t('doctors.form.deactivate')
              : t('doctors.form.activate')}
          </button>
          <Button
            type="submit"
            variant="nav"
            disabled={busy}
            className="min-h-[48px] sm:min-h-[44px]"
          >
            {busy ? t('doctors.form.saving') : t('doctors.form.save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
