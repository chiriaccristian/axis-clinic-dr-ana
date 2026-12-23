import { moneyApi } from '@org/cabinet-app-data-access';
import { formatMoney, formatMonth, t } from '@org/cabinet-app-util-i18n';
import {
  dateKey,
  isMonthKey,
  nextMonth,
  previousMonth,
  type MonthlyReport,
} from '@org/cabinet-models';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { codeOf, ErrorNote, secondaryButton } from './shared';

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; data: MonthlyReport };

const card = 'rounded-2xl border border-line bg-ivory p-4';

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={card} aria-label={title}>
      <h3 className="text-muted">{title}</h3>
      {children}
    </section>
  );
}

const big = 'mt-1 text-[22px] font-semibold text-ink';
const small = 'text-[15px] text-muted';

/** One month at a glance: money, visits, places, procedures. No names. */
export function ReportPage({
  now = () => new Date(),
  print = () => window.print(),
}: {
  now?: () => Date;
  print?: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const asked = params.get('month');
  const month = isMonthKey(asked) ? asked : dateKey(now()).slice(0, 7);
  const [state, setState] = useState<Load>({ status: 'loading' });

  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    moneyApi
      .report(month)
      .then((data) => live && setState({ status: 'ready', data }))
      .catch(
        (err: unknown) =>
          live && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      live = false;
    };
  }, [month]);

  return (
    <div>
      <Link
        to={`/money?month=${month}`}
        className="text-wine underline print:hidden"
      >
        {t('report.back')}
      </Link>
      <div className="mt-2 flex items-center justify-between gap-3">
        <h1 className="font-serif text-[30px] text-wine">
          {t('report.title')}
        </h1>
        <button
          type="button"
          className={`${secondaryButton} print:hidden`}
          onClick={print}
        >
          {t('report.print')}
        </button>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          className={`${secondaryButton} print:hidden`}
          aria-label={t('money.previous')}
          onClick={() => setParams({ month: previousMonth(month) })}
        >
          ‹
        </button>
        <h2 className="min-w-[170px] text-center text-[18px] font-semibold text-ink">
          {formatMonth(month)}
        </h2>
        <button
          type="button"
          className={`${secondaryButton} print:hidden`}
          aria-label={t('money.next')}
          onClick={() => setParams({ month: nextMonth(month) })}
        >
          ›
        </button>
      </div>

      {state.status === 'loading' && (
        <p className="mt-4 text-muted">{t('settings.loading')}</p>
      )}
      {state.status === 'error' && (
        <div className="mt-4">
          <ErrorNote code={state.code} />
        </div>
      )}
      {state.status === 'ready' && <Report data={state.data} />}
    </div>
  );
}

function Report({ data }: { data: MonthlyReport }) {
  const { money, previous, visits } = data;
  const before = formatMonth(previous.month).split(' ')[0];
  const compare = (bani: number) => (
    <p className={small}>
      {t('report.vsPrevious', { month: before, amount: formatMoney(bani) })}
    </p>
  );
  return (
    <>
      <h2 className="mt-6 font-serif text-[24px] text-wine">
        {t('report.money')}
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Card title={t('money.income')}>
          <p className={big}>{formatMoney(money.income.total)}</p>
          <p className={small}>
            {t('settings.line.surgery')}: {formatMoney(money.income.surgery)}
          </p>
          <p className={small}>
            {t('settings.line.aesthetic')}:{' '}
            {formatMoney(money.income.aesthetic)}
          </p>
          {compare(previous.income)}
        </Card>
        <Card title={t('money.expenses')}>
          <p className={big}>{formatMoney(money.expenses.total)}</p>
          <ul className={small}>
            {money.expenses.byCategory.map((row) => (
              <li key={row.name}>
                {row.name || t('money.unknownCategory')}:{' '}
                {formatMoney(row.bani)}
              </li>
            ))}
          </ul>
          {compare(previous.expenses)}
        </Card>
        <Card title={t('money.balance')}>
          <p
            className={`mt-1 text-[22px] font-semibold ${money.balance < 0 ? 'text-wine' : 'text-ink'}`}
          >
            {formatMoney(money.balance)}
          </p>
          {compare(previous.balance)}
        </Card>
      </div>

      <h2 className="mt-8 font-serif text-[24px] text-wine">
        {t('report.visits')}
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Card title={t('report.done')}>
          <p className={big}>{visits.done}</p>
          <p className={small}>
            {t('settings.line.surgery')}: {visits.byLine.surgery}
          </p>
          <p className={small}>
            {t('settings.line.aesthetic')}: {visits.byLine.aesthetic}
          </p>
          {visits.byLine.none > 0 && (
            <p className={small}>
              {t('report.noProcedure')}: {visits.byLine.none}
            </p>
          )}
        </Card>
        <Card title={t('report.newPatients')}>
          <p className={big}>{data.newPatients}</p>
          <p className={small}>
            {t('report.noShow')}: {visits.noShow}
          </p>
          <p className={small}>
            {t('report.cancelled')}: {visits.cancelled}
          </p>
          <p className={small}>
            {t('report.scheduled')}: {visits.scheduled}
          </p>
        </Card>
      </div>

      {visits.done === 0 ? (
        <p className="mt-4 text-muted">{t('report.noVisits')}</p>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Card title={t('report.byLocation')}>
            <Counts
              rows={visits.byLocation.map((row) => [row.name, row.count])}
            />
          </Card>
          <Card title={t('report.byProcedure')}>
            <Counts
              rows={visits.byProcedure.map((row) => [row.name, row.count])}
            />
          </Card>
        </div>
      )}
    </>
  );
}

function Counts({ rows }: { rows: [string, number][] }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {rows.map(([name, count]) => (
        <li key={name} className="flex justify-between gap-3 py-2 text-ink">
          <span>{name}</span>
          <span className="font-semibold">{count}</span>
        </li>
      ))}
    </ul>
  );
}
