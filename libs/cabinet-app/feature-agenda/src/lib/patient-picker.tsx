import { patientsApi } from '@org/cabinet-app-data-access';
import { t } from '@org/cabinet-app-util-i18n';
import type { PatientSummary } from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { inputClass, secondaryButton } from './shared';

export type PickedPatient = Pick<
  PatientSummary,
  'id' | 'lastName' | 'firstName'
>;

/**
 * Finds a patient by name or phone and picks one, or none (blocked time).
 * The search text goes in a POST body, never in the URL.
 */
export function PatientPicker({
  value,
  onChange,
  delayMs = 300,
}: {
  value: PickedPatient | null;
  onChange: (patient: PickedPatient | null) => void;
  delayMs?: number;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PatientSummary[]>([]);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) {
      setResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      patientsApi
        .search(text)
        .then((found) => active && setResults(found))
        .catch(() => active && setResults([]));
    }, delayMs);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, delayMs]);

  if (value)
    return (
      <div className="mt-1 flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-line bg-white px-3">
        <span className="font-medium text-ink">
          {value.lastName} {value.firstName}
        </span>
        <button
          type="button"
          className="text-wine underline"
          onClick={() => onChange(null)}
        >
          {t('agenda.patient.change')}
        </button>
      </div>
    );

  return (
    <div>
      <input
        type="search"
        aria-label={t('agenda.patient.search')}
        className={inputClass}
        placeholder={t('agenda.patient.searchHint')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {results.length > 0 && (
        <ul className="mt-2 space-y-2">
          {results.map((patient) => (
            <li key={patient.id}>
              <button
                type="button"
                className={`${secondaryButton} w-full justify-start`}
                onClick={() => {
                  setQuery('');
                  onChange(patient);
                }}
              >
                {patient.lastName} {patient.firstName}
                {patient.phone && (
                  <span className="ml-2 text-muted">{patient.phone}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
