import {
  isMonthKey,
  nextMonth,
  previousMonth,
  parseExpenseCategoryInput,
  parseExpenseInput,
  parseIncomeInput,
  parseMonth,
  summarizeMonth,
  type MoneyEntry,
} from './money.model.js';

const CATEGORY = '0b8f4c1e-2f6a-4c4b-9a59-3c1d2e4f5a6b';
const OTHER = '1c9f4c1e-2f6a-4c4b-9a59-3c1d2e4f5a6b';

describe('money inputs', () => {
  it('accepts an income per line of work', () => {
    expect(
      parseIncomeInput({ line: 'surgery', amountBani: 150_000, note: ' ' }),
    ).toEqual({
      ok: true,
      value: { line: 'surgery', amountBani: 150_000, note: null },
    });
    expect(parseIncomeInput({ line: 'dental', amountBani: 1 })).toEqual({
      ok: false,
      code: 'invalid_line',
    });
    expect(parseIncomeInput({ line: 'aesthetic', amountBani: 0 })).toEqual({
      ok: false,
      code: 'invalid_amount',
    });
    expect(parseIncomeInput({ line: 'aesthetic', amountBani: 1.5 })).toEqual({
      ok: false,
      code: 'invalid_amount',
    });
    expect(
      parseIncomeInput({
        line: 'aesthetic',
        amountBani: 1,
        note: 'x'.repeat(301),
      }),
    ).toEqual({ ok: false, code: 'invalid_note' });
  });

  it('accepts an expense of a kind', () => {
    expect(
      parseExpenseInput({
        categoryId: CATEGORY,
        amountBani: 5000,
        note: 'Benzină',
      }),
    ).toEqual({
      ok: true,
      value: { categoryId: CATEGORY, amountBani: 5000, note: 'Benzină' },
    });
    expect(parseExpenseInput({ categoryId: 'x', amountBani: 5000 })).toEqual({
      ok: false,
      code: 'invalid_category',
    });
    expect(parseExpenseInput({ categoryId: CATEGORY })).toEqual({
      ok: false,
      code: 'invalid_amount',
    });
  });

  it('accepts a kind of expense', () => {
    expect(parseExpenseCategoryInput({ name: ' Cursuri ' })).toEqual({
      ok: true,
      value: { name: 'Cursuri', active: true },
    });
    expect(
      parseExpenseCategoryInput({ name: 'Chirie', active: false }),
    ).toEqual({ ok: true, value: { name: 'Chirie', active: false } });
    expect(parseExpenseCategoryInput({ name: '' })).toEqual({
      ok: false,
      code: 'invalid_name',
    });
    expect(parseExpenseCategoryInput({ name: 'A', active: 'yes' })).toEqual({
      ok: false,
      code: 'invalid_active',
    });
  });
});

describe('months', () => {
  it('turns a month into Bucharest instants', () => {
    expect(parseMonth('2026-12')).toEqual({
      ok: true,
      value: {
        month: '2026-12',
        from: '2026-11-30T22:00:00.000Z',
        to: '2026-12-31T22:00:00.000Z',
      },
    });
    // Summer time: UTC+3.
    expect(parseMonth('2026-07')).toMatchObject({
      value: { from: '2026-06-30T21:00:00.000Z' },
    });
    for (const bad of ['2026-13', '2026-1', 202612, undefined])
      expect(parseMonth(bad)).toEqual({ ok: false, code: 'invalid_month' });
  });

  it('moves to the next month across the year end', () => {
    expect(nextMonth('2026-09')).toBe('2026-10');
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(previousMonth('2026-10')).toBe('2026-09');
    expect(previousMonth('2027-01')).toBe('2026-12');
    expect(isMonthKey('2027-01')).toBe(true);
    expect(isMonthKey('2027-00')).toBe(false);
  });

  it('adds up income per line and expenses per kind', () => {
    const entry = (e: Partial<MoneyEntry>): MoneyEntry => ({
      id: 'id',
      kind: 'income',
      line: null,
      categoryId: null,
      amountBani: 0,
      note: null,
      occurredAt: '2026-12-10T10:00:00.000Z',
      ...e,
    });
    const month = summarizeMonth('2026-12', [
      entry({ line: 'surgery', amountBani: 100_000 }),
      entry({ line: 'aesthetic', amountBani: 50_000 }),
      entry({ line: 'surgery', amountBani: 20_000 }),
      entry({ kind: 'expense', categoryId: CATEGORY, amountBani: 3000 }),
      entry({ kind: 'expense', categoryId: CATEGORY, amountBani: 2000 }),
      entry({ kind: 'expense', categoryId: OTHER, amountBani: 10_000 }),
    ]);
    expect(month.income).toEqual({
      surgery: 120_000,
      aesthetic: 50_000,
      total: 170_000,
    });
    expect(month.expenses).toEqual({
      total: 15_000,
      byCategory: { [CATEGORY]: 5000, [OTHER]: 10_000 },
    });
    expect(month.balance).toBe(155_000);
    expect(month.entries).toHaveLength(6);
  });
});
