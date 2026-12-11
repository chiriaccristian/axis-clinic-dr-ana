import { and, asc, eq } from 'drizzle-orm';
import type { Db } from './db';
import { doctors } from './schema';

export type Doctor = typeof doctors.$inferSelect;

export interface NewDoctor {
  name: string;
  clinic?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
}

export type DoctorUpdate = Partial<NewDoctor> & { active?: boolean };

/** The laboratory's clients. Every method is scoped to one tenant. */
export class DoctorsRepository {
  constructor(private readonly db: Db) {}

  async create(tenantId: string, input: NewDoctor): Promise<Doctor> {
    const [row] = await this.db
      .insert(doctors)
      .values({ ...input, tenantId })
      .returning();
    return row;
  }

  async findById(tenantId: string, id: string): Promise<Doctor | null> {
    const [row] = await this.db
      .select()
      .from(doctors)
      .where(and(eq(doctors.tenantId, tenantId), eq(doctors.id, id)));
    return row ?? null;
  }

  /** Active doctors by default; pass `includeInactive` for all of them. */
  async list(
    tenantId: string,
    options: { includeInactive?: boolean } = {},
  ): Promise<Doctor[]> {
    return this.db
      .select()
      .from(doctors)
      .where(
        and(
          eq(doctors.tenantId, tenantId),
          options.includeInactive ? undefined : eq(doctors.active, true),
        ),
      )
      .orderBy(asc(doctors.name));
  }

  /** Returns null when the doctor does not exist in this tenant. */
  async update(
    tenantId: string,
    id: string,
    patch: DoctorUpdate,
  ): Promise<Doctor | null> {
    const [row] = await this.db
      .update(doctors)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(doctors.tenantId, tenantId), eq(doctors.id, id)))
      .returning();
    return row ?? null;
  }
}
