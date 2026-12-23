import { appointmentsApi, catalogApi } from '@org/cabinet-app-data-access';
import { formatDate, t } from '@org/cabinet-app-util-i18n';
import {
  type Appointment,
  type Location,
  type Procedure,
  addDays,
  dateKey,
  range,
  timeKey,
  toUtcIso,
  weekStart,
} from '@org/cabinet-models';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AppointmentForm,
  statusLabel,
  type AppointmentPreset,
} from './appointment-form';
import { RecallsPanel } from './recalls-panel';
import { codeOf, ErrorNote, primaryButton, secondaryButton } from './shared';

type View = 'day' | 'week';
type Editing = {
  appointment: Appointment | null;
  preset?: AppointmentPreset;
  date?: string;
} | null;
type State =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; items: Appointment[] };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A day's heading, e.g. "miercuri, 23 decembrie 2026". */
const dayTitle = (date: string) => formatDate(toUtcIso(date, '12:00'));

function AppointmentCard({
  item,
  onEdit,
}: {
  item: Appointment;
  onEdit: () => void;
}) {
  const muted = item.status === 'cancelled' || item.status === 'no_show';
  const title = item.procedure?.name ?? t('agenda.blocked');
  return (
    <li
      className={`flex gap-3 rounded-2xl border border-line bg-ivory p-4 ${muted ? 'opacity-60' : ''}`}
      style={{ borderLeft: `6px solid ${item.location.color}` }}
    >
      <div className="w-14 shrink-0 text-[15px] font-semibold text-ink">
        {timeKey(item.startsAt)}
        <span className="block font-normal text-muted">
          {timeKey(item.endsAt)}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className={`font-semibold text-ink ${muted ? 'line-through' : ''}`}>
          {title}
        </p>
        {item.patient && (
          <Link
            to={`/patients/${item.patient.id}`}
            className="block text-wine underline"
          >
            {item.patient.lastName} {item.patient.firstName}
          </Link>
        )}
        <p className="text-[15px] text-muted">
          {item.location.name}
          {item.status !== 'scheduled' && ` · ${statusLabel(item.status)}`}
        </p>
      </div>
      <button
        type="button"
        onClick={onEdit}
        aria-label={t('agenda.editAt', { time: timeKey(item.startsAt) })}
        className="min-h-[44px] self-start px-2 text-wine underline"
      >
        {t('agenda.editShort')}
      </button>
    </li>
  );
}

/** The agenda at "/": one day or one week, in Bucharest time. */
export function AgendaPage({
  now = () => new Date(),
  searchDelayMs,
}: {
  now?: () => Date;
  searchDelayMs?: number;
}) {
  const [params, setParams] = useSearchParams();
  const today = dateKey(now());
  const requested = params.get('date');
  const date = requested && DATE.test(requested) ? requested : today;
  const view: View = params.get('view') === 'week' ? 'week' : 'day';
  const first = view === 'week' ? weekStart(date) : date;
  const days = view === 'week' ? 7 : 1;

  const [catalog, setCatalog] = useState<{
    locations: Location[];
    procedures: Procedure[];
  } | null>(null);
  const [state, setState] = useState<State>({ status: 'loading' });
  const [editing, setEditing] = useState<Editing>(null);
  const [version, setVersion] = useState(0);
  const formRef = useRef<HTMLDivElement>(null);

  // The form opens at the top; bring it into view when it is opened from
  // further down (a recall below the agenda).
  useEffect(() => {
    if (editing) formRef.current?.scrollIntoView?.({ block: 'start' });
  }, [editing]);

  useEffect(() => {
    let active = true;
    Promise.all([catalogApi.locations(), catalogApi.procedures()])
      .then(
        ([locations, procedures]) =>
          active && setCatalog({ locations, procedures }),
      )
      .catch(() => active && setCatalog({ locations: [], procedures: [] }));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    const { from, to } = range(first, days);
    appointmentsApi
      .list(from, to)
      .then((items) => active && setState({ status: 'ready', items }))
      .catch(
        (err: unknown) =>
          active && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      active = false;
    };
  }, [first, days, version]);

  const go = useCallback(
    (next: { date?: string; view?: View }) => {
      setEditing(null);
      setParams({ date: next.date ?? date, view: next.view ?? view });
    },
    [date, view, setParams],
  );

  const items = state.status === 'ready' ? state.items : [];
  const dayList = Array.from({ length: days }, (_, i) => addDays(first, i));
  const hasLocations = Boolean(
    catalog && catalog.locations.some((l) => l.active),
  );

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-serif text-[30px] text-wine">
          {t('page.agenda.title')}
        </h1>
        {hasLocations && !editing && (
          <button
            type="button"
            className={primaryButton}
            onClick={() => setEditing({ appointment: null })}
          >
            {t('agenda.add')}
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={secondaryButton}
          aria-label={
            view === 'week' ? t('agenda.prevWeek') : t('agenda.prevDay')
          }
          onClick={() => go({ date: addDays(date, -days) })}
        >
          ‹
        </button>
        <button
          type="button"
          className={secondaryButton}
          onClick={() => go({ date: today })}
        >
          {t('agenda.today')}
        </button>
        <button
          type="button"
          className={secondaryButton}
          aria-label={
            view === 'week' ? t('agenda.nextWeek') : t('agenda.nextDay')
          }
          onClick={() => go({ date: addDays(date, days) })}
        >
          ›
        </button>
        <div
          className="ml-auto flex rounded-full border border-line"
          role="group"
          aria-label={t('agenda.view')}
        >
          {(['day', 'week'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              onClick={() => go({ view: value })}
              className={`min-h-[44px] rounded-full px-4 ${view === value ? 'bg-wine text-ivory' : 'text-ink'}`}
            >
              {value === 'day' ? t('agenda.viewDay') : t('agenda.viewWeek')}
            </button>
          ))}
        </div>
      </div>

      {catalog && !hasLocations && (
        <p className="mt-4 rounded-2xl border border-line bg-ivory p-4 text-ink">
          {t('agenda.needLocation')}{' '}
          <Link to="/settings" className="text-wine underline">
            {t('nav.settings')}
          </Link>
        </p>
      )}

      {editing && catalog && (
        <div className="mt-4 scroll-mt-4" ref={formRef}>
          <AppointmentForm
            appointment={editing.appointment}
            preset={editing.preset}
            date={editing.date ?? date}
            locations={catalog.locations}
            procedures={catalog.procedures}
            searchDelayMs={searchDelayMs}
            onDone={(saved) => {
              setEditing(null);
              if (saved) setVersion((v) => v + 1);
            }}
          />
        </div>
      )}

      {state.status === 'loading' && (
        <p className="mt-4 text-muted">{t('agenda.loading')}</p>
      )}
      {state.status === 'error' && (
        <div className="mt-4">
          <ErrorNote code={state.code} />
        </div>
      )}
      {state.status === 'ready' &&
        dayList.map((day) => {
          const dayItems = items.filter(
            (item) => dateKey(item.startsAt) === day,
          );
          return (
            <section key={day} className="mt-6">
              <h2
                className={`text-[17px] font-semibold ${day === today ? 'text-wine' : 'text-ink'}`}
              >
                {dayTitle(day)}
              </h2>
              {dayItems.length === 0 ? (
                <p className="mt-2 text-muted">{t('agenda.empty')}</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {dayItems.map((item) => (
                    <AppointmentCard
                      key={item.id}
                      item={item}
                      onEdit={() => setEditing({ appointment: item })}
                    />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      {!editing && (
        <RecallsPanel
          today={today}
          version={version}
          onBook={(recall) =>
            setEditing({
              appointment: null,
              preset: {
                patient: recall.patient,
                procedureId: recall.procedure.id,
              },
              date: recall.dueOn < today ? today : recall.dueOn,
            })
          }
        />
      )}
    </div>
  );
}
