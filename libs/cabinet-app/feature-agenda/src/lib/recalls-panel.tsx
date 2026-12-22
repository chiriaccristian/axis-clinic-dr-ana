import { recallsApi } from '@org/cabinet-app-data-access';
import { formatShortDate, t } from '@org/cabinet-app-util-i18n';
import { addDays, toUtcIso, type Recall } from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { codeOf, ErrorNote, secondaryButton } from './shared';

/** Recalls due within this many days (and overdue ones) are shown. */
export const RECALL_WINDOW_DAYS = 14;

const shortDate = (date: string) => formatShortDate(toUtcIso(date, '12:00'));

/**
 * "De rechemat": patients due back soon or already overdue, to call and
 * book. Booking the same procedure again, or "Rezolvat", takes them off.
 */
export function RecallsPanel({
  today,
  version,
  onBook,
}: {
  today: string;
  /** Bumped by the page after a save, to load the list again. */
  version: number;
  onBook: (recall: Recall) => void;
}) {
  const [recalls, setRecalls] = useState<Recall[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    recallsApi
      .list()
      .then((items) => {
        if (!active) return;
        setRecalls(items);
        setError(null);
      })
      .catch((err: unknown) => active && setError(codeOf(err)));
    return () => {
      active = false;
    };
  }, [version, reload]);

  function dismiss(recall: Recall) {
    recallsApi.dismiss(recall.appointmentId).then(
      () => setReload((n) => n + 1),
      (err: unknown) => setError(codeOf(err)),
    );
  }

  const limit = addDays(today, RECALL_WINDOW_DAYS);
  const due = recalls.filter((recall) => recall.dueOn <= limit);
  if (due.length === 0 && !error) return null;

  return (
    <section
      className="mt-6 rounded-2xl border border-line bg-white p-4"
      aria-labelledby="recalls-title"
    >
      <h2 id="recalls-title" className="text-[17px] font-semibold text-wine">
        {t('recalls.title', { count: String(due.length) })}
      </h2>
      <ErrorNote code={error} />
      <ul className="mt-2 divide-y divide-line" aria-label={t('recalls.list')}>
        {due.map((recall) => (
          <li key={recall.appointmentId} className="py-3">
            <Link
              to={`/patients/${recall.patient.id}`}
              className="font-medium text-wine underline"
            >
              {recall.patient.lastName} {recall.patient.firstName}
            </Link>
            <p className="text-[15px] text-ink">{recall.procedure.name}</p>
            <p
              className={`text-[14px] ${recall.dueOn < today ? 'font-semibold text-wine' : 'text-muted'}`}
            >
              {recall.dueOn < today
                ? t('recalls.overdue', { date: shortDate(recall.dueOn) })
                : t('recalls.due', { date: shortDate(recall.dueOn) })}
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                className={secondaryButton}
                onClick={() => onBook(recall)}
              >
                {t('recalls.book')}
              </button>
              <button
                type="button"
                className={secondaryButton}
                onClick={() => dismiss(recall)}
              >
                {t('recalls.dismiss')}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
