import { appointmentsApi } from '@org/cabinet-app-data-access';
import { formatShortDate, formatTime, t } from '@org/cabinet-app-util-i18n';
import { dateKey, type Appointment } from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { codeOf, ErrorNote } from './shared';

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; visits: Appointment[] };

/** The patient's visits on the record, newest first: what, where, when. */
export function PatientHistory({
  patientId,
  now = () => new Date(),
}: {
  patientId: string;
  now?: () => Date;
}) {
  const [state, setState] = useState<Load>({ status: 'loading' });

  useEffect(() => {
    let live = true;
    appointmentsApi
      .forPatient(patientId)
      .then((visits) => live && setState({ status: 'ready', visits }))
      .catch(
        (err: unknown) =>
          live && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      live = false;
    };
  }, [patientId]);

  const at = now().toISOString();
  return (
    <section className="mt-8" aria-labelledby="history-title">
      <h2 id="history-title" className="font-serif text-[24px] text-wine">
        {t('history.title')}
      </h2>
      {state.status === 'loading' && (
        <p className="mt-3 text-muted">{t('patients.loading')}</p>
      )}
      {state.status === 'error' && <ErrorNote code={state.code} />}
      {state.status === 'ready' &&
        (state.visits.length === 0 ? (
          <p className="mt-3 text-muted">{t('history.empty')}</p>
        ) : (
          <ul className="mt-3 space-y-2" aria-label={t('history.title')}>
            {state.visits.map((visit) => {
              const upcoming = visit.startsAt > at;
              return (
                <li
                  key={visit.id}
                  className="rounded-2xl border border-line bg-white p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium text-ink">
                      {visit.procedure?.name ?? t('history.noProcedure')}
                    </p>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[13px] ${upcoming ? 'bg-wine text-ivory' : 'bg-blush text-muted'}`}
                    >
                      {upcoming && visit.status === 'scheduled'
                        ? t('history.upcoming')
                        : t(`agenda.status.${visit.status}`)}
                    </span>
                  </div>
                  <p className="text-[14px] text-muted">
                    {formatShortDate(visit.startsAt)}{' '}
                    {dateKey(visit.startsAt).slice(0, 4)},{' '}
                    {formatTime(visit.startsAt)} · {visit.location.name}
                    {visit.procedure &&
                      ` · ${t(`settings.line.${visit.procedure.line}`)}`}
                  </p>
                </li>
              );
            })}
          </ul>
        ))}
    </section>
  );
}
