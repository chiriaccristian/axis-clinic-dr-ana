import { and, asc, eq } from 'drizzle-orm';
import type { Db } from './db';
import { services } from './schema';

export type Service = typeof services.$inferSelect;

export interface NewService {
  name: string;
  description?: string | null;
  category?: string | null;
  /** In bani (1 RON = 100 bani). */
  priceBani?: number | null;
}

export type ServiceUpdate = Partial<NewService> & { active?: boolean };

/** The laboratory's service catalog. Every method is scoped to one tenant. */
export class ServicesRepository {
  constructor(private readonly db: Db) {}

  async create(tenantId: string, input: NewService): Promise<Service> {
    const [row] = await this.db
      .insert(services)
      .values({ ...input, tenantId })
      .returning();
    return row;
  }

  async findById(tenantId: string, id: string): Promise<Service | null> {
    const [row] = await this.db
      .select()
      .from(services)
      .where(and(eq(services.tenantId, tenantId), eq(services.id, id)));
    return row ?? null;
  }

  /** Active services by default; pass `includeInactive` for the full catalog. */
  async list(
    tenantId: string,
    options: { includeInactive?: boolean } = {},
  ): Promise<Service[]> {
    return this.db
      .select()
      .from(services)
      .where(
        and(
          eq(services.tenantId, tenantId),
          options.includeInactive ? undefined : eq(services.active, true),
        ),
      )
      .orderBy(asc(services.category), asc(services.name));
  }

  /** Returns null when the service does not exist in this tenant. */
  async update(
    tenantId: string,
    id: string,
    patch: ServiceUpdate,
  ): Promise<Service | null> {
    const [row] = await this.db
      .update(services)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(services.tenantId, tenantId), eq(services.id, id)))
      .returning();
    return row ?? null;
  }
}
