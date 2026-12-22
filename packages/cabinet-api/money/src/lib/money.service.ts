import {
  AuditRepository,
  expenseCategories,
  moneyEntries,
  type Db,
} from '@org/cabinet-api-data';
import { HttpError } from '@org/cabinet-api-core';
import {
  summarizeMonth,
  type ExpenseCategory,
  type ExpenseCategoryInput,
  type ExpenseInput,
  type IncomeInput,
  type MoneyEntry,
  type MoneyMonth,
} from '@org/cabinet-models';
import { and, asc, desc, eq, gte, lt, sql } from 'drizzle-orm';

/** Who acts: the practice and the logged-in user. */
export interface Actor {
  tenantId: string;
  userId: string;
}

/** The kinds a practice starts with (Cristian, 2026-12-22). */
export const DEFAULT_EXPENSE_CATEGORIES = ['Consumabile', 'Transport'];

const categoryColumns = {
  id: expenseCategories.id,
  name: expenseCategories.name,
  active: expenseCategories.active,
};

const entryColumns = {
  id: moneyEntries.id,
  kind: moneyEntries.kind,
  line: moneyEntries.line,
  categoryId: moneyEntries.categoryId,
  amountBani: moneyEntries.amountBani,
  note: moneyEntries.note,
  occurredAt: moneyEntries.occurredAt,
};

type EntryRow = Omit<MoneyEntry, 'occurredAt'> & { occurredAt: Date };

const toEntry = (row: EntryRow): MoneyEntry => ({
  ...row,
  occurredAt: row.occurredAt.toISOString(),
});

/** Postgres unique_violation, also when wrapped by the driver. */
function isUniqueViolation(err: unknown): boolean {
  for (let e = err; e instanceof Error; e = e.cause) {
    if ((e as { code?: unknown }).code === '23505') return true;
  }
  return false;
}

/**
 * Income and expenses of one practice. Every query filters by the tenant;
 * the entry time is the server's clock, never the client's.
 */
export class MoneyService {
  private readonly audit: AuditRepository;

  constructor(private readonly db: Db) {
    this.audit = new AuditRepository(db);
  }

  /** Active kinds first, then by name; a new practice gets the defaults. */
  async categories(tenantId: string): Promise<ExpenseCategory[]> {
    const list = () =>
      this.db
        .select(categoryColumns)
        .from(expenseCategories)
        .where(eq(expenseCategories.tenantId, tenantId))
        .orderBy(desc(expenseCategories.active), asc(expenseCategories.name));
    const rows = await list();
    if (rows.length > 0) return rows;
    await this.db
      .insert(expenseCategories)
      .values(DEFAULT_EXPENSE_CATEGORIES.map((name) => ({ tenantId, name })))
      .onConflictDoNothing();
    return list();
  }

  async createCategory(
    tenantId: string,
    input: ExpenseCategoryInput,
  ): Promise<ExpenseCategory> {
    try {
      const [row] = await this.db
        .insert(expenseCategories)
        .values({ ...input, tenantId })
        .returning(categoryColumns);
      return row;
    } catch (err) {
      if (isUniqueViolation(err))
        throw new HttpError(409, 'category_exists', 'Category exists');
      throw err;
    }
  }

  /** Null when the kind does not exist in this practice. */
  async updateCategory(
    tenantId: string,
    id: string,
    input: ExpenseCategoryInput,
  ): Promise<ExpenseCategory | null> {
    try {
      const [row] = await this.db
        .update(expenseCategories)
        .set(input)
        .where(
          and(
            eq(expenseCategories.tenantId, tenantId),
            eq(expenseCategories.id, id),
          ),
        )
        .returning(categoryColumns);
      return row ?? null;
    } catch (err) {
      if (isUniqueViolation(err))
        throw new HttpError(409, 'category_exists', 'Category exists');
      throw err;
    }
  }

  /** The entries of [from, to), newest first, with the month's totals. */
  async month(
    tenantId: string,
    month: string,
    from: string,
    to: string,
  ): Promise<MoneyMonth> {
    const rows = await this.db
      .select(entryColumns)
      .from(moneyEntries)
      .where(
        and(
          eq(moneyEntries.tenantId, tenantId),
          gte(moneyEntries.occurredAt, new Date(from)),
          lt(moneyEntries.occurredAt, new Date(to)),
        ),
      )
      .orderBy(desc(moneyEntries.occurredAt), desc(moneyEntries.createdAt));
    return summarizeMonth(month, rows.map(toEntry));
  }

  async addIncome(actor: Actor, input: IncomeInput): Promise<MoneyEntry> {
    return this.insert(actor, {
      kind: 'income',
      line: input.line,
      amountBani: input.amountBani,
      note: input.note,
    });
  }

  /** Only to an active kind of this practice. */
  async addExpense(actor: Actor, input: ExpenseInput): Promise<MoneyEntry> {
    const [category] = await this.db
      .select({ id: expenseCategories.id })
      .from(expenseCategories)
      .where(
        and(
          eq(expenseCategories.tenantId, actor.tenantId),
          eq(expenseCategories.id, input.categoryId),
          eq(expenseCategories.active, true),
        ),
      );
    if (!category)
      throw new HttpError(400, 'invalid_category', 'Unknown category');
    return this.insert(actor, {
      kind: 'expense',
      categoryId: input.categoryId,
      amountBani: input.amountBani,
      note: input.note,
    });
  }

  /** Removes an entry saved by mistake; false when it is not there. */
  async remove(actor: Actor, id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(moneyEntries)
      .where(
        and(eq(moneyEntries.tenantId, actor.tenantId), eq(moneyEntries.id, id)),
      )
      .returning({ id: moneyEntries.id });
    if (deleted.length === 0) return false;
    await this.record(actor, 'delete', id);
    return true;
  }

  private async insert(
    actor: Actor,
    values: Pick<typeof moneyEntries.$inferInsert, 'kind' | 'amountBani'> &
      Partial<typeof moneyEntries.$inferInsert>,
  ): Promise<MoneyEntry> {
    const [row] = await this.db
      .insert(moneyEntries)
      .values({
        ...values,
        tenantId: actor.tenantId,
        createdBy: actor.userId,
        occurredAt: sql`now()`,
      })
      .returning(entryColumns);
    await this.record(actor, 'create', row.id);
    return toEntry(row);
  }

  private record(actor: Actor, action: 'create' | 'delete', id: string) {
    return this.audit.record({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      action,
      entityType: 'money_entry',
      entityId: id,
    });
  }
}
