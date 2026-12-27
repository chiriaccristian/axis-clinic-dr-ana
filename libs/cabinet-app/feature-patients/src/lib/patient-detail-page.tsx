import { patientsApi } from '@org/cabinet-app-data-access';
import { t, type MessageKey } from '@org/cabinet-app-util-i18n';
import type { Patient } from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PatientConsents } from './patient-consents';
import { PatientDelete } from './patient-delete';
import { PatientHistory } from './patient-history';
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
        <Link to={`/patients/${patient.id}/edit`} className={secondaryButton}>
          {t('patients.edit')}
        </Link>
      </div>
      {patient.allergies && (
        <p
          role="note"
          className="mt-4 rounded-2xl border border-wine bg-ivory p-4 text-wine"
        >
          <strong>{t('patients.field.allergies')}:</strong> {patient.allergies}
        </p>
      )}
      <dl className="mt-4 rounded-2xl border border-line bg-ivory px-4">
        <Row label="patients.field.phone" value={patient.phone} />
        <Row label="patients.field.email" value={patient.email} />
        <Row label="patients.field.birthDate" value={birth} />
        <Row label="patients.field.address" value={patient.address} />
        <Row label="patients.field.allergies" value={patient.allergies} />
        <Row label="patients.field.medicalNotes" value={patient.medicalNotes} />
        <Row
          label="patients.field.photoConsentOn"
          value={
            patient.photoConsentOn
              ? t('patients.photoConsentSigned', {
                  date: displayDate(patient.photoConsentOn),
                })
              : t('patients.photoConsentNone')
          }
        />
      </dl>
      <PatientConsents patientId={patient.id} />
      <PatientHistory patientId={patient.id} />
      <PatientPhotos
        patientId={patient.id}
        hasConsent={patient.photoConsentOn !== null}
      />
      <PatientDelete patientId={patient.id} name={fullName(patient)} />
    </div>
  );
}
