import { patientsApi } from '@org/cabinet-app-data-access';
import { t, type MessageKey } from '@org/cabinet-app-util-i18n';
import { parsePatientInput, type Patient } from '@org/cabinet-models';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { usePatient } from './patient-detail-page';
import {
  BackLink,
  codeOf,
  ErrorNote,
  Field,
  inputClass,
  primaryButton,
  secondaryButton,
} from './shared';

type Values = Record<
  | 'lastName'
  | 'firstName'
  | 'phone'
  | 'email'
  | 'birthDate'
  | 'address'
  | 'allergies'
  | 'medicalNotes'
  | 'photoConsentOn',
  string
>;

function valuesOf(patient: Patient | null): Values {
  return {
    lastName: patient?.lastName ?? '',
    firstName: patient?.firstName ?? '',
    phone: patient?.phone ?? '',
    email: patient?.email ?? '',
    birthDate: patient?.birthDate ?? '',
    address: patient?.address ?? '',
    allergies: patient?.allergies ?? '',
    medicalNotes: patient?.medicalNotes ?? '',
    photoConsentOn: patient?.photoConsentOn ?? '',
  };
}

/** New patient at /patients/new. */
export function NewPatientPage() {
  return <PatientForm patient={null} />;
}

/** Edit at /patients/:id/edit, once the record has loaded. */
export function EditPatientPage() {
  const { id = '' } = useParams();
  const state = usePatient(id);
  if (state.status === 'loading')
    return <p className="text-muted">{t('patients.loading')}</p>;
  if (state.status === 'error') return <ErrorNote code={state.code} />;
  return <PatientForm patient={state.patient} />;
}

function PatientForm({ patient }: { patient: Patient | null }) {
  const navigate = useNavigate();
  const [values, setValues] = useState(() => valuesOf(patient));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const back = patient ? `/patients/${patient.id}` : '/patients';

  const bind = (name: keyof Values) => ({
    value: values[name],
    onChange: (e: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: e.target.value })),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parsePatientInput(values);
    if (!parsed.ok) return setError(parsed.code);
    setSaving(true);
    setError(null);
    (patient
      ? patientsApi.update(patient.id, parsed.value)
      : patientsApi.create(parsed.value)
    ).then(
      (saved) => navigate(`/patients/${saved.id}`, { replace: true }),
      (err: unknown) => {
        setSaving(false);
        setError(codeOf(err));
      },
    );
  }

  const text = (name: keyof Values, label: MessageKey, extra: object = {}) => (
    <Field label={t(label)}>
      <input className={inputClass} {...extra} {...bind(name)} />
    </Field>
  );

  return (
    <div>
      <BackLink to={back} />
      <h1 className="mt-2 font-serif text-[30px] text-wine">
        {patient ? t('patients.editTitle') : t('patients.newTitle')}
      </h1>
      <form
        onSubmit={submit}
        noValidate
        aria-label={patient ? t('patients.editTitle') : t('patients.newTitle')}
        className="mt-4 space-y-4 rounded-2xl border border-line bg-ivory p-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {text('lastName', 'patients.field.lastName', { autoComplete: 'off' })}
          {text('firstName', 'patients.field.firstName', {
            autoComplete: 'off',
          })}
          {text('phone', 'patients.field.phone', {
            type: 'tel',
            inputMode: 'tel',
          })}
          {text('email', 'patients.field.email', {
            type: 'email',
            inputMode: 'email',
          })}
          {text('birthDate', 'patients.field.birthDate', { type: 'date' })}
          {text('address', 'patients.field.address', {
            autoComplete: 'off',
          })}
        </div>
        <Field label={t('patients.field.allergies')}>
          <textarea
            className={`${inputClass} py-2`}
            rows={2}
            {...bind('allergies')}
          />
        </Field>
        <Field label={t('patients.field.medicalNotes')}>
          <textarea
            className={`${inputClass} py-2`}
            rows={5}
            {...bind('medicalNotes')}
          />
        </Field>
        <div>
          {text('photoConsentOn', 'patients.field.photoConsentOn', {
            type: 'date',
          })}
          <p className="mt-1 text-[14px] text-muted">
            {t('patients.photoConsentHint')}
          </p>
        </div>
        <ErrorNote code={error} />
        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className={`${primaryButton} flex-1 sm:flex-none`}
          >
            {saving ? t('patients.saving') : t('patients.save')}
          </button>
          <button
            type="button"
            onClick={() => navigate(back)}
            className={`${secondaryButton} flex-1 sm:flex-none`}
          >
            {t('patients.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}
