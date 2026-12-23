import {
  appointments,
  locations,
  patients,
  procedures,
  type Db,
} from '@org/cabinet-api-data';
import {
  parseMonth,
  previousMonth,
  type MonthlyReport,
} from '@org/cabinet-models';
import { and, count, eq, gte, lt } from 'drizzle-orm';
import type { MoneyService } from './money.service';

const byCount = <T extends { count: number; name: string }>(a: T, b: T) =>
  b.count - a.count || a.name.localeCompare(b.name, 'ro');

/**
 * The monthly report: the register's totals, the month before, and what
 * the agenda shows was done. Counts and sums only: no patient is named.
 */
export class ReportsService {
  constructor(
    private readonly db: Db,
    private readonly money: MoneyService,
  ) {}

  async monthly(tenantId: string, month: string): Promise<MonthlyReport> {
    const { from, to } = this.range(month);
    const before = previousMonth(month);
    const previousRange = this.range(before);
    const [current, previous, categories] = await Promise.all([
      this.money.month(tenantId, month, from, to),
      this.money.month(tenantId, before, previousRange.from, previousRange.to),
      this.money.categories(tenantId),
    ]);
    const names = new Map(categories.map((c) => [c.id, c.name]));

    const inMonth = and(
      eq(appointments.tenantId, tenantId),
      gte(appointments.startsAt, new Date(from)),
      lt(appointments.startsAt, new Date(to)),
    );
    const done = and(inMonth, eq(appointments.status, 'done'));
    const [statuses, places, kinds, [created]] = await Promise.all([
      this.db
        .select({ status: appointments.status, count: count() })
        .from(appointments)
        .where(inMonth)
        .groupBy(appointments.status),
      this.db
        .select({ name: locations.name, count: count() })
        .from(appointments)
        .innerJoin(locations, eq(locations.id, appointments.locationId))
        .where(done)
        .groupBy(locations.id, locations.name),
      this.db
        .select({
          name: procedures.name,
          line: procedures.line,
          count: count(),
        })
        .from(appointments)
        .leftJoin(procedures, eq(procedures.id, appointments.procedureId))
        .where(done)
        .groupBy(procedures.id, procedures.name, procedures.line),
      this.db
        .select({ count: count() })
        .from(patients)
        .where(
          and(
            eq(patients.tenantId, tenantId),
            gte(patients.createdAt, new Date(from)),
            lt(patients.createdAt, new Date(to)),
          ),
        ),
    ]);

    const status = (name: string) =>
      statuses.find((row) => row.status === name)?.count ?? 0;
    const byLine = { surgery: 0, aesthetic: 0, none: 0 };
    const byProcedure: MonthlyReport['visits']['byProcedure'] = [];
    for (const row of kinds) {
      if (row.name && row.line) {
        byLine[row.line] += row.count;
        byProcedure.push({ name: row.name, line: row.line, count: row.count });
      } else {
        byLine.none += row.count;
      }
    }

    return {
      month,
      money: {
        income: current.income,
        expenses: {
          total: current.expenses.total,
          byCategory: Object.entries(current.expenses.byCategory)
            .map(([id, bani]) => ({ name: names.get(id) ?? '', bani }))
            .sort((a, b) => b.bani - a.bani),
        },
        balance: current.balance,
      },
      previous: {
        month: before,
        income: previous.income.total,
        expenses: previous.expenses.total,
        balance: previous.balance,
      },
      visits: {
        done: status('done'),
        noShow: status('no_show'),
        cancelled: status('cancelled'),
        scheduled: status('scheduled'),
        byLine,
        byLocation: places.sort(byCount),
        byProcedure: byProcedure.sort(byCount),
      },
      newPatients: created.count,
    };
  }

  private range(month: string) {
    const parsed = parseMonth(month);
    if (!parsed.ok) throw new Error('invalid month');
    return parsed.value;
  }
}
