import { moneyApi } from '@org/cabinet-app-data-access';
import {
  formatMoney,
  formatMonth,
  formatShortDate,
  formatTime,
  t,
} from '@org/cabinet-app-util-i18n';
import {
  dateKey,
  isMonthKey,
  nextMonth,
  previousMonth,
  type ExpenseCategory,
  type MoneyEntry,
  type MoneyMonth,
} from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EntryForm } from './entry-form';
import { codeOf, ErrorNote, primaryButton, secondaryButton } from './shared';

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; data: MoneyMonth };

/** The internal register: a month of income and expenses, with totals. */
export function MoneyPage({
  now = () => new Date(),
}: {
  /** The clock, replaceable in tests. */
  now?: () => Date;
}) {
  const currentMonth = () => dateKey(now()).slice(0, 7);
  const [params, setParams] = useSearchParams();
  const asked = params.get('month');
  const month = isMonthKey(asked) ? asked : currentMonth();
  const [state, setState] = useState<Load>({ status: 'loading' });
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [adding, setAdding] = useState<'income' | 'expense' | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    moneyApi
      .categories()
      .then((list) => live && setCategories(list))
      // Without the kinds the page still works; names show as unknown.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    moneyApi
      .month(month)
      .then((data) => live && setState({ status: 'ready', data }))
      .catch(
        (err: unknown) =>
          live && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      live = false;
    };
  }, [month, version]);

  const reload = () => setVersion((v) => v + 1);
  const go = (next: string) => {
    setAdding(null);
    setParams({ month: next });
  };
  const categoryName = (id: string | null) =>
    categories.find((c) => c.id === id)?.name ?? t('money.unknownCategory');

  return (
    <div>
      <h1 className="font-serif text-[30px] text-wine">
        {t('page.money.title')}
      </h1>
      <p className="mt-2 text-muted">{t('money.intro')}</p>

      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          className={secondaryButton}
          aria-label={t('money.previous')}
          onClick={() => go(previousMonth(month))}
        >
          ‹
        </button>
        <h2 className="min-w-[170px] text-center text-[18px] font-semibold text-ink">
          {formatMonth(month)}
        </h2>
        <button
          type="button"
          className={secondaryButton}
          aria-label={t('money.next')}
          onClick={() => go(nextMonth(month))}
        >
          ›
        </button>
        <Link
          to={`/money/report?month=${month}`}
          className="ml-auto text-wine underline"
        >
          {t('money.reportLink')}
        </Link>
      </div>

      {state.status === 'ready' && (
        <Totals data={state.data} categoryName={categoryName} />
      )}

      {adding ? (
        <div className="mt-6">
          <EntryForm
            kind={adding}
            categories={categories}
            onCategoryAdded={(category) =>
              setCategories((list) => [...list, category])
            }
            onDone={(saved) => {
              setAdding(null);
              if (!saved) return;
              // A new entry carries the current time: show this month.
              if (month === currentMonth()) reload();
              else go(currentMonth());
            }}
          />
        </div>
      ) : (
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            className={`${primaryButton} flex-1 sm:flex-none`}
            onClick={() => setAdding('income')}
          >
            {t('money.addIncome')}
          </button>
          <button
            type="button"
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-full border border-wine px-5 font-semibold text-wine sm:flex-none"
            onClick={() => setAdding('expense')}
          >
            {t('money.addExpense')}
          </button>
        </div>
      )}

      <section className="mt-8">
        <h2 className="font-serif text-[24px] text-wine">
          {t('money.entries')}
        </h2>
        {state.status === 'loading' && (
          <p className="mt-3 text-muted">{t('settings.loading')}</p>
        )}
        {state.status === 'error' && (
          <div className="mt-3">
            <ErrorNote code={state.code} />
          </div>
        )}
        {state.status === 'ready' &&
          (state.data.entries.length === 0 ? (
            <p className="mt-3 text-muted">{t('money.empty')}</p>
          ) : (
            <ul className="mt-3 space-y-2" aria-label={t('money.entries')}>
              {state.data.entries.map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  label={
                    entry.line
                      ? t('money.incomeLabel', {
                          line: t(`settings.line.${entry.line}`),
                        })
                      : t('money.expenseLabel', {
                          category: categoryName(entry.categoryId),
                        })
                  }
                  onDeleted={reload}
                />
              ))}
            </ul>
          ))}
      </section>
    </div>
  );
}

function Totals({
  data,
  categoryName,
}: {
  data: MoneyMonth;
  categoryName: (id: string) => string;
}) {
  const card = 'rounded-2xl border border-line bg-ivory p-4';
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
      <section className={card} aria-label={t('money.income')}>
        <p className="text-muted">{t('money.income')}</p>
        <p className="mt-1 text-[22px] font-semibold text-ink">
          {formatMoney(data.income.total)}
        </p>
        <p className="mt-1 text-[15px] text-muted">
          {t('settings.line.surgery')}: {formatMoney(data.income.surgery)}
        </p>
        <p className="text-[15px] text-muted">
          {t('settings.line.aesthetic')}: {formatMoney(data.income.aesthetic)}
        </p>
      </section>
      <section className={card} aria-label={t('money.expenses')}>
        <p className="text-muted">{t('money.expenses')}</p>
        <p className="mt-1 text-[22px] font-semibold text-ink">
          {formatMoney(data.expenses.total)}
        </p>
        <ul className="mt-1 text-[15px] text-muted">
          {Object.entries(data.expenses.byCategory).map(([id, bani]) => (
            <li key={id}>
              {categoryName(id)}: {formatMoney(bani)}
            </li>
          ))}
        </ul>
      </section>
      <section className={card} aria-label={t('money.balance')}>
        <p className="text-muted">{t('money.balance')}</p>
        <p
          className={`mt-1 text-[22px] font-semibold ${data.balance < 0 ? 'text-wine' : 'text-ink'}`}
        >
          {formatMoney(data.balance)}
        </p>
      </section>
    </div>
  );
}

function EntryRow({
  entry,
  label,
  onDeleted,
}: {
  entry: MoneyEntry;
  label: string;
  onDeleted: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const when = `${formatShortDate(entry.occurredAt)}, ${formatTime(entry.occurredAt)}`;
  const income = entry.kind === 'income';

  function remove() {
    setError(null);
    moneyApi
      .remove(entry.id)
      .then(onDeleted)
      .catch((err: unknown) => {
        setError(codeOf(err));
        setConfirming(false);
      });
  }

  return (
    <li className="rounded-2xl border border-line bg-white p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-ink">{label}</p>
          <p className="text-[14px] text-muted">{when}</p>
          {entry.note && (
            <p className="mt-1 break-words text-[15px] text-ink">
              {entry.note}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <p className={`font-semibold ${income ? 'text-ink' : 'text-wine'}`}>
            {income ? '+' : '−'}
            {formatMoney(entry.amountBani)}
          </p>
          {!confirming && (
            <button
              type="button"
              className="-mr-2 min-h-[44px] px-2 text-[15px] text-muted underline"
              aria-label={t('money.deleteItem', { when })}
              onClick={() => setConfirming(true)}
            >
              {t('money.delete')}
            </button>
          )}
        </div>
      </div>
      {confirming && (
        <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
          <span className="text-[15px] text-ink">
            {t('money.confirmDelete')}
          </span>
          <button
            type="button"
            className={`${secondaryButton} border-wine text-wine`}
            onClick={remove}
          >
            {t('money.delete')}
          </button>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => setConfirming(false)}
          >
            {t('money.keep')}
          </button>
        </div>
      )}
      <ErrorNote code={error} />
    </li>
  );
}
