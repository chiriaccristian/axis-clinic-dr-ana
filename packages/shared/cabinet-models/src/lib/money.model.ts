import { PRACTICE_LINES, type PracticeLine } from './catalog.model.js';
import {
  asRecord,
  fail,
  isUuid,
  ok,
  optionalText,
  requiredText,
  wholeNumber,
  type Parsed,
} from './validation.js';
import { toUtcIso } from './zoned-time.js';

/** A kind of expense: consumables, transport, ... */
export interface ExpenseCategory {
  id: string;
  name: string;
  active: boolean;
}

export type ExpenseCategoryInput = Omit<ExpenseCategory, 'id'>;

export type MoneyKind = 'income' | 'expense';

/** One line of the internal money register. */
export interface MoneyEntry {
  id: string;
  kind: MoneyKind;
  /** Income only: surgery or aesthetics. */
  line: PracticeLine | null;
  /** Expense only. */
  categoryId: string | null;
  amountBani: number;
  note: string | null;
  /** Set by the server when the entry is saved (ISO date-time). */
  occurredAt: string;
}

export interface IncomeInput {
  line: PracticeLine;
  amountBani: number;
  note: string | null;
}

export interface ExpenseInput {
  categoryId: string;
  amountBani: number;
  note: string | null;
}

/** A month of the register with its totals, all in bani. */
export interface MoneyMonth {
  month: string;
  entries: MoneyEntry[];
  income: Record<PracticeLine, number> & { total: number };
  expenses: { total: number; byCategory: Record<string, number> };
  /** Income minus expenses. */
  balance: number;
}

/** Up to 1,000,000 lei per entry. */
export const MAX_ENTRY_BANI = 100_000_000;

function amountAndNote(body: Record<string, unknown>) {
  const amountBani = wholeNumber(body['amountBani'], 1, MAX_ENTRY_BANI);
  if (amountBani === null) return fail<never>('invalid_amount');
  const note = optionalText(body['note'], 300);
  if (note === undefined) return fail<never>('invalid_note');
  return ok({ amountBani, note });
}

export function parseIncomeInput(input: unknown): Parsed<IncomeInput> {
  const body = asRecord(input);
  const line = body['line'];
  if (!PRACTICE_LINES.includes(line as PracticeLine))
    return fail('invalid_line');
  const rest = amountAndNote(body);
  if (!rest.ok) return rest;
  return ok({ line: line as PracticeLine, ...rest.value });
}

export function parseExpenseInput(input: unknown): Parsed<ExpenseInput> {
  const body = asRecord(input);
  const categoryId = body['categoryId'];
  if (!isUuid(categoryId)) return fail('invalid_category');
  const rest = amountAndNote(body);
  if (!rest.ok) return rest;
  return ok({ categoryId, ...rest.value });
}

export function parseExpenseCategoryInput(
  input: unknown,
): Parsed<ExpenseCategoryInput> {
  const body = asRecord(input);
  const name = requiredText(body['name'], 60);
  if (!name) return fail('invalid_name');
  const active = body['active'] === undefined ? true : body['active'];
  if (typeof active !== 'boolean') return fail('invalid_active');
  return ok({ name, active });
}

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** The next calendar month of a YYYY-MM key. */
export function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/** The previous calendar month of a YYYY-MM key. */
export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** Whether a value is a YYYY-MM key. */
export function isMonthKey(value: unknown): value is string {
  return typeof value === 'string' && MONTH.test(value);
}

/** A YYYY-MM key as its Bucharest start and end instants (end exclusive). */
export function parseMonth(
  value: unknown,
): Parsed<{ month: string; from: string; to: string }> {
  if (!isMonthKey(value)) return fail('invalid_month');
  return ok({
    month: value,
    from: toUtcIso(`${value}-01`, '00:00'),
    to: toUtcIso(`${nextMonth(value)}-01`, '00:00'),
  });
}

/** Adds up a month of entries. */
export function summarizeMonth(
  month: string,
  entries: MoneyEntry[],
): MoneyMonth {
  const income = { surgery: 0, aesthetic: 0, total: 0 };
  const expenses = { total: 0, byCategory: {} as Record<string, number> };
  for (const entry of entries) {
    if (entry.kind === 'income' && entry.line) {
      income[entry.line] += entry.amountBani;
      income.total += entry.amountBani;
    } else if (entry.kind === 'expense' && entry.categoryId) {
      expenses.byCategory[entry.categoryId] =
        (expenses.byCategory[entry.categoryId] ?? 0) + entry.amountBani;
      expenses.total += entry.amountBani;
    }
  }
  return {
    month,
    entries,
    income,
    expenses,
    balance: income.total - expenses.total,
  };
}
