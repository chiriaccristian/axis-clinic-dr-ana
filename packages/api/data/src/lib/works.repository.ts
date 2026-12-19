import { and, asc, count, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { Db } from './db';
import {
  doctors,
  mediaFiles,
  users,
  workItems,
  workTechnicians,
  works,
} from './schema';

export type WorkRow = typeof works.$inferSelect;
export type WorkItemRow = typeof workItems.$inferSelect;

/** A work with its doctor's name, its lines and its technicians. */
export interface WorkRecord extends WorkRow {
  doctorName: string;
  items: WorkItemRow[];
  technicians: Array<{ userId: string; username: string }>;
  /** Uploaded photos and documents. */
  fileCount: number;
}

export interface WorkItemValues {
  serviceId: string;
  serviceName: string;
  quantity: number;
  unitPriceBani: number;
}

export interface WorkValues {
  doctorId: string;
  patientName: string | null;
  receivedOn: string;
  dueOn: string | null;
  deliveredOn: string | null;
  shade: string | null;
  status: WorkRow['status'];
  paymentStatus: WorkRow['paymentStatus'];
  adjustmentBani: number;
  adjustmentReason: string | null;
  totalBani: number;
  notes: string | null;
  items: WorkItemValues[];
  technicianIds: string[];
}

/**
 * The laboratory's work register. Every method is scoped to one tenant.
 * Writes that touch several tables should run inside a transaction: pass
 * the transaction as `db`.
 */
export class WorksRepository {
  constructor(private readonly db: Db) {}

  async create(tenantId: string, values: WorkValues): Promise<string> {
    const { items, technicianIds, ...work } = values;
    const [row] = await this.db
      .insert(works)
      .values({ ...work, tenantId })
      .returning({ id: works.id });
    await this.writeLines(tenantId, row.id, items, technicianIds);
    return row.id;
  }

  /** Replaces the whole work. Returns false when it is not in this tenant. */
  async replace(
    tenantId: string,
    id: string,
    values: WorkValues,
  ): Promise<boolean> {
    const { items, technicianIds, ...work } = values;
    const updated = await this.db
      .update(works)
      .set({ ...work, updatedAt: new Date() })
      .where(and(eq(works.tenantId, tenantId), eq(works.id, id)))
      .returning({ id: works.id });
    if (updated.length === 0) return false;
    await this.db.delete(workItems).where(eq(workItems.workId, id));
    await this.db.delete(workTechnicians).where(eq(workTechnicians.workId, id));
    await this.writeLines(tenantId, id, items, technicianIds);
    return true;
  }

  async setStatus(
    tenantId: string,
    id: string,
    patch: Pick<WorkRow, 'status' | 'deliveredOn'>,
  ): Promise<boolean> {
    const updated = await this.db
      .update(works)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(works.tenantId, tenantId), eq(works.id, id)))
      .returning({ id: works.id });
    return updated.length > 0;
  }

  /**
   * Locks the work's row until the transaction ends, so two people joining
   * at once cannot push it past its limit. Returns its technicians, in
   * order, or null when the work is not in this tenant.
   */
  async lockTechnicians(
    tenantId: string,
    id: string,
  ): Promise<Array<{ userId: string; position: number }> | null> {
    const [row] = await this.db
      .select({ id: works.id })
      .from(works)
      .where(and(eq(works.tenantId, tenantId), eq(works.id, id)))
      .for('update');
    if (!row) return null;
    const rows = await this.db
      .select({
        userId: workTechnicians.userId,
        position: workTechnicians.position,
      })
      .from(workTechnicians)
      .where(eq(workTechnicians.workId, id))
      .orderBy(asc(workTechnicians.position));
    return rows;
  }

  /** Puts someone last on a work's team; the others stay. */
  async addTechnician(
    tenantId: string,
    id: string,
    userId: string,
    position: number,
  ): Promise<void> {
    await this.db
      .insert(workTechnicians)
      .values({ tenantId, workId: id, userId, position });
    await this.touch(tenantId, id);
  }

  async removeTechnician(
    tenantId: string,
    id: string,
    userId: string,
  ): Promise<void> {
    await this.db
      .delete(workTechnicians)
      .where(
        and(
          eq(workTechnicians.tenantId, tenantId),
          eq(workTechnicians.workId, id),
          eq(workTechnicians.userId, userId),
        ),
      );
    await this.touch(tenantId, id);
  }

  private async touch(tenantId: string, id: string): Promise<void> {
    await this.db
      .update(works)
      .set({ updatedAt: new Date() })
      .where(and(eq(works.tenantId, tenantId), eq(works.id, id)));
  }

  /** Items and technicians go with it (ON DELETE CASCADE). */
  async delete(tenantId: string, id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(works)
      .where(and(eq(works.tenantId, tenantId), eq(works.id, id)))
      .returning({ id: works.id });
    return deleted.length > 0;
  }

  /** Active people of the laboratory who can be put on a work. */
  async listTeam(
    tenantId: string,
  ): Promise<
    Array<{ id: string; username: string; role: 'manager' | 'technician' }>
  > {
    const rows = await this.db
      .select({ id: users.id, username: users.username, role: users.role })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.status, 'active')))
      .orderBy(asc(users.username));
    return rows.flatMap((row) =>
      row.role === 'super_admin' ? [] : [{ ...row, role: row.role }],
    );
  }

  /** Cheaper than findById when only existence matters. */
  async exists(tenantId: string, id: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: works.id })
      .from(works)
      .where(and(eq(works.tenantId, tenantId), eq(works.id, id)));
    return row !== undefined;
  }

  async findById(tenantId: string, id: string): Promise<WorkRecord | null> {
    const [record] = await this.load(
      and(eq(works.tenantId, tenantId), eq(works.id, id)),
    );
    return record ?? null;
  }

  /** Works received between two days (inclusive), newest first. */
  async listReceived(
    tenantId: string,
    range: { from: string; to: string },
    filter: { doctorId?: string } = {},
  ): Promise<WorkRecord[]> {
    return this.load(
      and(
        eq(works.tenantId, tenantId),
        gte(works.receivedOn, range.from),
        lte(works.receivedOn, range.to),
        filter.doctorId ? eq(works.doctorId, filter.doctorId) : undefined,
      ),
    );
  }

  private async load(where: ReturnType<typeof and>): Promise<WorkRecord[]> {
    const rows = await this.db
      .select({ work: works, doctorName: doctors.name })
      .from(works)
      .innerJoin(doctors, eq(doctors.id, works.doctorId))
      .where(where)
      .orderBy(desc(works.receivedOn), desc(works.createdAt));
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.work.id);
    const [items, technicians, files] = await Promise.all([
      this.db
        .select()
        .from(workItems)
        .where(inArray(workItems.workId, ids))
        .orderBy(asc(workItems.position)),
      this.db
        .select({
          workId: workTechnicians.workId,
          userId: workTechnicians.userId,
          username: users.username,
        })
        .from(workTechnicians)
        .innerJoin(users, eq(users.id, workTechnicians.userId))
        .where(inArray(workTechnicians.workId, ids))
        .orderBy(asc(workTechnicians.position)),
      this.db
        .select({ workId: mediaFiles.workId, files: count() })
        .from(mediaFiles)
        .where(
          and(
            inArray(mediaFiles.workId, ids),
            eq(mediaFiles.status, 'uploaded'),
          ),
        )
        .groupBy(mediaFiles.workId),
    ]);
    return rows.map(({ work, doctorName }) => ({
      ...work,
      doctorName,
      items: items.filter((i) => i.workId === work.id),
      technicians: technicians
        .filter((t) => t.workId === work.id)
        .map(({ userId, username }) => ({ userId, username })),
      fileCount: files.find((f) => f.workId === work.id)?.files ?? 0,
    }));
  }

  private async writeLines(
    tenantId: string,
    workId: string,
    items: WorkItemValues[],
    technicianIds: string[],
  ): Promise<void> {
    if (items.length > 0)
      await this.db.insert(workItems).values(
        items.map((item, position) => ({
          ...item,
          tenantId,
          workId,
          position,
        })),
      );
    if (technicianIds.length > 0)
      await this.db.insert(workTechnicians).values(
        technicianIds.map((userId, position) => ({
          tenantId,
          workId,
          userId,
          position,
        })),
      );
  }
}
