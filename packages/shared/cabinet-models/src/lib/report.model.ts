import type { PracticeLine } from './catalog.model.js';

/** One month of the practice: money from the register, visits from the agenda. */
export interface MonthlyReport {
  month: string;
  money: {
    income: Record<PracticeLine, number> & { total: number };
    /** By kind of expense, largest first; all in bani. */
    expenses: { total: number; byCategory: { name: string; bani: number }[] };
    balance: number;
  };
  /** The month before, to compare with. */
  previous: {
    month: string;
    income: number;
    expenses: number;
    balance: number;
  };
  visits: {
    /** Appointments that start in the month, by status. */
    done: number;
    noShow: number;
    cancelled: number;
    scheduled: number;
    /** Done visits only, below. */
    byLine: Record<PracticeLine, number> & { none: number };
    byLocation: { name: string; count: number }[];
    byProcedure: { name: string; line: PracticeLine; count: number }[];
  };
  /** Patient records created in the month. */
  newPatients: number;
}
