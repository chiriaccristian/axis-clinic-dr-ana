import { patientsApi } from '@org/cabinet-app-data-access';
import { t, type MessageKey } from '@org/cabinet-app-util-i18n';
import { patientCode, type Patient } from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { PatientConsents } from './patient-consents';
import { PatientDelete } from './patient-delete';
import { NewProcedure } from './new-procedure';
import { PatientHistory } from './patient-history';
import { ImageConsentRow } from './image-consent-row';
import { PatientPhotos } from './patient-photos';
import {
  ageOn,
  BackLink,
  codeOf,
  displayDate,
  ErrorNote,
  fullName,
  secondaryButton,
} from './shared';

type State =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; patient: Patient };

/** Loads one patient by the :id route parameter. */
export function usePatient(id: string): State {
  const [state, setState] = useState<State>({ status: 'loading' });
  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    patientsApi
      .get(id)
      .then((patient) => active && setState({ status: 'ready', patient }))
      .catch(
        (err: unknown) =>
          active && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      active = false;
    };
  }, [id]);
  return state;
}

function Row({ label, value }: { label: MessageKey; value: string | null }) {
  return (
    <div className="border-b border-line py-3 last:border-0">
      <dt className="text-[13px] uppercase tracking-wide text-muted">
        {t(label)}
      </dt>
      <dd className="mt-1 whitespace-pre-line text-ink">
        {value ?? t('patients.none')}
      </dd>
    </div>
  );
}

export function PatientDetailPage({ today = new Date() }: { today?: Date }) {
  const { id = '' } = useParams();
  const state = usePatient(id);
  const location = useLocation();
  const pickProcedure = isPickProcedure(location.state);

  if (state.status === 'loading')
    return <p className="text-muted">{t('patients.loading')}</p>;
  if (state.status === 'error')
    return (
      <div>
        <BackLink to="/patients" />
        <ErrorNote code={state.code} />
      </div>
    );

  const { patient } = state;
  const birth = patient.birthDate
    ? t('patients.birthWithAge', {
        date: displayDate(patient.birthDate),
        age: ageOn(patient.birthDate, today),
      })
    : null;
  return (
    <div>
      <BackLink to="/patients" />
      <div className="mt-2 flex items-start justify-between gap-3">
        <h1 className="font-serif text-[30px] text-wine">
          {fullName(patient)}
        </h1>
        <div className="flex flex-wrap justify-end gap-2">
          <Link
            to={`/patients/${patient.id}/edit`}
            className={`${secondaryButton} w-[128px] px-0`}
          >
            {t('patients.edit')}
          </Link>
          <NewProcedure patientId={patient.id} openAtStart={pickProcedure} />
        </div>
      </div>
      <dl className="mt-4 rounded-2xl border border-line bg-ivory px-4">
        <Row
          label="patients.field.number"
          value={patientCode(patient.number)}
        />
        <Row label="patients.field.phone" value={patient.phone} />
        <Row label="patients.field.email" value={patient.email} />
        <Row label="patients.field.birthDate" value={birth} />
        <Row label="patients.field.address" value={patient.address} />
        <Row label="patients.field.medicalNotes" value={patient.medicalNotes} />
        <ImageConsentRow patientId={patient.id} />
      </dl>
      <PatientConsents patientId={patient.id} />
      <PatientHistory patientId={patient.id} />
      <PatientPhotos patientId={patient.id} />
      <PatientDelete patientId={patient.id} name={fullName(patient)} />
    </div>
  );
}

/** Set by the new-patient form after "Salvează". */
function isPickProcedure(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'pickProcedure' in state &&
    state.pickProcedure === true
  );
}
