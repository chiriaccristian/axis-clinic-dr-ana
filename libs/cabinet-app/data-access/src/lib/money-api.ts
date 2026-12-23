import type {
  ExpenseCategory,
  ExpenseCategoryInput,
  ExpenseInput,
  IncomeInput,
  MoneyEntry,
  MoneyMonth,
  MonthlyReport,
} from '@org/cabinet-models';
import { apiRequest } from './api-client';

/** The internal money register: a month with totals, entries and kinds. */
export const moneyApi = {
  month: (month: string) =>
    apiRequest<MoneyMonth>(`/money?month=${encodeURIComponent(month)}`),
  addIncome: (input: IncomeInput) =>
    apiRequest<MoneyEntry>('/money/income', { method: 'POST', body: input }),
  addExpense: (input: ExpenseInput) =>
    apiRequest<MoneyEntry>('/money/expenses', { method: 'POST', body: input }),
  remove: (id: string) =>
    apiRequest<void>(`/money/${id}`, { method: 'DELETE' }),
  /** Totals, the month before and the agenda's counts: no names. */
  report: (month: string) =>
    apiRequest<MonthlyReport>(
      `/reports/monthly?month=${encodeURIComponent(month)}`,
    ),
  categories: () => apiRequest<ExpenseCategory[]>('/money/categories'),
  createCategory: (input: ExpenseCategoryInput) =>
    apiRequest<ExpenseCategory>('/money/categories', {
      method: 'POST',
      body: input,
    }),
};
