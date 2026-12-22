import { patientsApi } from '@org/cabinet-app-data-access';
import { t } from '@org/cabinet-app-util-i18n';
import type { PatientSummary } from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  codeOf,
  displayDate,
  ErrorNote,
  fullName,
  inputClass,
  primaryButton,
} from './shared';

/** Wait this long after the last key before searching. */
export const SEARCH_DELAY_MS = 300;

type State =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; items: PatientSummary[] };

/** The patients changed last, or those matching what is typed. */
export function PatientsPage({
  delayMs = SEARCH_DELAY_MS,
}: {
  delayMs?: number;
}) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    const text = query.trim();
    const timer = setTimeout(
      () => {
        (text ? patientsApi.search(text) : patientsApi.recent())
          .then((items) => active && setState({ status: 'ready', items }))
          .catch(
            (err: unknown) =>
              active && setState({ status: 'error', code: codeOf(err) }),
          );
      },
      text ? delayMs : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, delayMs]);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-serif text-[30px] text-wine">
          {t('page.patients.title')}
        </h1>
        <Link to="/patients/new" className={primaryButton}>
          {t('patients.add')}
        </Link>
      </div>
      <label className="mt-4 block">
        <span className="sr-only">{t('patients.search')}</span>
        <input
          type="search"
          className={inputClass}
          placeholder={t('patients.searchHint')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <p className="mt-3 text-[15px] text-muted">
        {query.trim() ? t('patients.results') : t('patients.recent')}
      </p>
      <div className="mt-2">
        {state.status === 'loading' && (
          <p className="text-muted">{t('patients.loading')}</p>
        )}
        {state.status === 'error' && <ErrorNote code={state.code} />}
        {state.status === 'ready' &&
          (state.items.length === 0 ? (
            <p className="text-muted">
              {query.trim() ? t('patients.noResults') : t('patients.empty')}
            </p>
          ) : (
            <ul className="space-y-2">
              {state.items.map((patient) => (
                <li key={patient.id}>
                  <Link
                    to={`/patients/${patient.id}`}
                    className="block min-h-[56px] rounded-2xl border border-line bg-ivory px-4 py-3 hover:border-wine"
                  >
                    <span className="block font-semibold text-ink">
                      {fullName(patient)}
                    </span>
                    <span className="block text-[15px] text-muted">
                      {[
                        patient.phone,
                        patient.birthDate && displayDate(patient.birthDate),
                      ]
                        .filter(Boolean)
                        .join(' · ') || '\u00a0'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </div>
  );
}
