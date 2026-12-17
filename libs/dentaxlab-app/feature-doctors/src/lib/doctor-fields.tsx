import { t } from '@org/dentaxlab-app-util-i18n';
import type { DoctorInput, LabDoctor } from '@org/models';
import { TextField } from '@org/ui';
import { useId } from 'react';

/** Inputs shared by the add form and the edit dialog. */
export function DoctorFields({ doctor }: { doctor?: LabDoctor }) {
  const notesId = useId();
  return (
    <>
      <TextField
        label={t('doctors.form.name')}
        name="name"
        autoComplete="off"
        defaultValue={doctor?.name}
        required
        maxLength={120}
      />
      <TextField
        label={t('doctors.form.clinic')}
        name="clinic"
        autoComplete="off"
        defaultValue={doctor?.clinic ?? ''}
        maxLength={500}
      />
      <TextField
        label={t('doctors.form.city')}
        name="city"
        autoComplete="off"
        defaultValue={doctor?.city ?? ''}
        maxLength={500}
      />
      <TextField
        label={t('doctors.form.phone')}
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        defaultValue={doctor?.phone ?? ''}
        maxLength={40}
      />
      <TextField
        label={t('doctors.form.email')}
        name="email"
        type="email"
        autoComplete="off"
        defaultValue={doctor?.email ?? ''}
        maxLength={500}
      />
      <div>
        <label
          htmlFor={notesId}
          className="text-[9px] tracking-[0.14em] text-muted uppercase"
        >
          {t('doctors.form.notes')}
        </label>
        <textarea
          id={notesId}
          name="notes"
          rows={2}
          maxLength={500}
          defaultValue={doctor?.notes ?? ''}
          className="block w-full resize-y border-0 border-b border-line bg-transparent py-[9px] text-wine outline-0"
        />
      </div>
    </>
  );
}

/** Empty fields become null on the server. */
export function readDoctorForm(form: FormData): DoctorInput {
  const text = (name: string) => String(form.get(name) ?? '');
  return {
    name: text('name'),
    clinic: text('clinic'),
    city: text('city'),
    phone: text('phone'),
    email: text('email'),
    notes: text('notes'),
  };
}
