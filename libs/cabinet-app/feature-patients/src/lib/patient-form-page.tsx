import { patientsApi } from '@org/cabinet-app-data-access';
import { t, type MessageKey } from '@org/cabinet-app-util-i18n';
import {
  parsePatientInput,
  patientFieldErrors,
  REQUIRED_PATIENT_FIELDS,
  type Patient,
  type PatientField,
} from '@org/cabinet-models';
import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { usePatient } from './patient-detail-page';
import {
  BackLink,
  codeOf,
  ErrorNote,
  Field,
  inputClass,
  invalidInputClass,
  primaryButton,
  secondaryButton,
} from './shared';

type Values = Record<PatientField, string>;
type FieldErrors = Partial<Record<PatientField, string>>;

const REQUIRED: ReadonlySet<PatientField> = new Set(REQUIRED_PATIENT_FIELDS);

function valuesOf(patient: Patient | null): Values {
  return {
    lastName: patient?.lastName ?? '',
    firstName: patient?.firstName ?? '',
    phone: patient?.phone ?? '',
    email: patient?.email ?? '',
    birthDate: patient?.birthDate ?? '',
    address: patient?.address ?? '',
    medicalNotes: patient?.medicalNotes ?? '',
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
  // Shown once Salvează finds problems, then rechecked on every change, so
  // a highlight goes away as soon as its field is right.
  const [fieldErrors, setFieldErrors] = useState<FieldErrors | null>(null);
  const [saving, setSaving] = useState(false);
  const inputs = useRef(new Map<PatientField, HTMLElement>());
  const idPrefix = useId();
  const back = patient ? `/patients/${patient.id}` : '/patients';

  const bind = (name: PatientField) => {
    const fieldError = fieldErrors?.[name] ?? null;
    return {
      value: values[name],
      onChange: (e: { target: { value: string } }) => {
        const next = { ...values, [name]: e.target.value };
        setValues(next);
        if (fieldErrors) setFieldErrors(patientFieldErrors(next));
      },
      ref: (el: HTMLElement | null) => {
        if (el) inputs.current.set(name, el);
        else inputs.current.delete(name);
      },
      required: REQUIRED.has(name),
      'aria-invalid': fieldError ? true : undefined,
      'aria-describedby': fieldError ? `${idPrefix}-${name}` : undefined,
    };
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parsePatientInput(values);
    if (!parsed.ok) {
      // Highlight every field to fix and put the cursor on the first one.
      const errors = patientFieldErrors(values);
      setFieldErrors(errors);
      setError('patient_fields');
      const [first] = Object.keys(errors) as PatientField[];
      // Centred, so the label and the message stay in view on a phone.
      const input = inputs.current.get(first);
      input?.focus({ preventScroll: true });
      input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setFieldErrors(null);
    setSaving(true);
    setError(null);
    (patient
      ? patientsApi.update(patient.id, parsed.value)
      : patientsApi.create(parsed.value)
    ).then(
      (saved) =>
        navigate(`/patients/${saved.id}`, {
          replace: true,
          // A new patient usually came in for a procedure: open its picker.
          state: patient ? undefined : { pickProcedure: true },
        }),
      (err: unknown) => {
        setSaving(false);
        setError(codeOf(err));
      },
    );
  }

  const field = (
    name: PatientField,
    label: MessageKey,
    input: ReactElement,
  ) => (
    <Field
      label={t(label)}
      required={REQUIRED.has(name)}
      error={fieldErrors?.[name] ?? null}
      errorId={`${idPrefix}-${name}`}
    >
      {input}
    </Field>
  );
  const classOf = (name: PatientField) =>
    fieldErrors?.[name] ? invalidInputClass : inputClass;
  const text = (name: PatientField, label: MessageKey, extra: object = {}) =>
    field(
      name,
      label,
      <input className={classOf(name)} {...extra} {...bind(name)} />,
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
        {field(
          'medicalNotes',
          'patients.field.medicalNotes',
          <textarea
            className={`${classOf('medicalNotes')} py-2`}
            rows={5}
            {...bind('medicalNotes')}
          />,
        )}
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
