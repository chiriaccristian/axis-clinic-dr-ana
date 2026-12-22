import { moneyApi } from '@org/cabinet-app-data-access';
import { t } from '@org/cabinet-app-util-i18n';
import {
  leiToBani,
  PRACTICE_LINES,
  type ExpenseCategory,
  type PracticeLine,
} from '@org/cabinet-models';
import { useState, type FormEvent } from 'react';
import {
  codeOf,
  ErrorNote,
  Field,
  inputClass,
  primaryButton,
  secondaryButton,
} from './shared';

const choice = (selected: boolean) =>
  `min-h-[44px] rounded-full border px-4 ${selected ? 'border-wine bg-wine text-ivory' : 'border-line text-ink'}`;

/**
 * A new income (surgery or aesthetics) or expense (of a kind). The time
 * is not asked: the server stamps it when the entry is saved.
 */
export function EntryForm({
  kind,
  categories,
  onCategoryAdded,
  onDone,
}: {
  kind: 'income' | 'expense';
  categories: ExpenseCategory[];
  onCategoryAdded: (category: ExpenseCategory) => void;
  onDone: (saved: boolean) => void;
}) {
  const active = categories.filter((c) => c.active);
  const [line, setLine] = useState<PracticeLine | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [newCategory, setNewCategory] = useState<string | null>(null);

  const title =
    kind === 'income' ? t('money.newIncome') : t('money.newExpense');

  function submit(event: FormEvent) {
    event.preventDefault();
    if (kind === 'income' && !line) return setError('invalid_line');
    if (kind === 'expense' && !categoryId) return setError('invalid_category');
    const amountBani = leiToBani(amount);
    if (!amountBani) return setError('invalid_amount');
    const text = note.trim() || null;
    setSaving(true);
    setError(null);
    const save = line
      ? moneyApi.addIncome({ line, amountBani, note: text })
      : moneyApi.addExpense({
          categoryId: categoryId as string,
          amountBani,
          note: text,
        });
    save
      .then(() => onDone(true))
      .catch((err: unknown) => {
        setError(codeOf(err));
        setSaving(false);
      });
  }

  function addCategory() {
    const name = (newCategory ?? '').trim();
    if (!name) return setError('invalid_name');
    setError(null);
    moneyApi
      .createCategory({ name, active: true })
      .then((category) => {
        onCategoryAdded(category);
        setCategoryId(category.id);
        setNewCategory(null);
      })
      .catch((err: unknown) => setError(codeOf(err)));
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={title}
      className="space-y-4 rounded-2xl border border-line bg-ivory p-4"
    >
      <h2 className="font-serif text-[22px] text-wine">{title}</h2>
      {kind === 'income' ? (
        <div role="group" aria-label={t('money.line')}>
          <p className="text-[15px] font-medium text-ink">{t('money.line')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PRACTICE_LINES.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={line === value}
                className={choice(line === value)}
                onClick={() => setLine(value)}
              >
                {t(`settings.line.${value}`)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div role="group" aria-label={t('money.category')}>
          <p className="text-[15px] font-medium text-ink">
            {t('money.category')}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {active.map((category) => (
              <button
                key={category.id}
                type="button"
                aria-pressed={categoryId === category.id}
                className={choice(categoryId === category.id)}
                onClick={() => setCategoryId(category.id)}
              >
                {category.name}
              </button>
            ))}
            {newCategory === null && (
              <button
                type="button"
                className="min-h-[44px] rounded-full border border-dashed border-wine px-4 text-wine"
                onClick={() => setNewCategory('')}
              >
                {t('money.addCategory')}
              </button>
            )}
          </div>
          {newCategory !== null && (
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <div className="min-w-[200px] flex-1">
                <Field label={t('money.categoryName')}>
                  <input
                    className={inputClass}
                    value={newCategory}
                    maxLength={60}
                    onChange={(e) => setNewCategory(e.target.value)}
                  />
                </Field>
              </div>
              <button
                type="button"
                className={secondaryButton}
                onClick={addCategory}
              >
                {t('money.saveCategory')}
              </button>
              <button
                type="button"
                className={secondaryButton}
                onClick={() => setNewCategory(null)}
              >
                {t('settings.cancel')}
              </button>
            </div>
          )}
        </div>
      )}
      <Field label={t('money.amount')}>
        <input
          className={inputClass}
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </Field>
      <Field label={t('money.note')}>
        <input
          className={inputClass}
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <ErrorNote code={error} />
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={saving}
          className={`${primaryButton} flex-1 sm:flex-none`}
        >
          {saving ? t('settings.saving') : t('settings.save')}
        </button>
        <button
          type="button"
          className={`${secondaryButton} min-h-[48px] flex-1 sm:flex-none`}
          onClick={() => onDone(false)}
        >
          {t('settings.cancel')}
        </button>
      </div>
    </form>
  );
}
