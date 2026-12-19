import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Db } from './db';
import { mediaFiles, users } from './schema';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MediaFile = typeof mediaFiles.$inferSelect;
export type MediaKind = MediaFile['kind'];

export class MediaRepository {
  constructor(private readonly db: Db) {}

  async insertPending(
    tenantId: string,
    input: Omit<typeof mediaFiles.$inferInsert, 'tenantId' | 'status'>,
  ): Promise<MediaFile> {
    const [row] = await this.db
      .insert(mediaFiles)
      .values({ ...input, tenantId, status: 'pending' })
      .returning();
    return row;
  }

  async findById(tenantId: string, id: string): Promise<MediaFile | null> {
    const [row] = await this.db
      .select()
      .from(mediaFiles)
      .where(and(eq(mediaFiles.tenantId, tenantId), eq(mediaFiles.id, id)));
    return row ?? null;
  }

  async listForService(
    tenantId: string,
    serviceId: string,
    kind?: MediaKind,
  ): Promise<MediaFile[]> {
    return this.db
      .select()
      .from(mediaFiles)
      .where(
        and(
          eq(mediaFiles.tenantId, tenantId),
          eq(mediaFiles.serviceId, serviceId),
          eq(mediaFiles.status, 'uploaded'),
          kind ? eq(mediaFiles.kind, kind) : undefined,
        ),
      )
      .orderBy(desc(mediaFiles.createdAt));
  }

  /** Uploaded files of a work, newest first. */
  async listForWork(tenantId: string, workId: string): Promise<MediaFile[]> {
    return this.db
      .select()
      .from(mediaFiles)
      .where(
        and(
          eq(mediaFiles.tenantId, tenantId),
          eq(mediaFiles.workId, workId),
          eq(mediaFiles.status, 'uploaded'),
        ),
      )
      .orderBy(desc(mediaFiles.createdAt));
  }

  /** Uploaded files of a work. */
  async countForWork(tenantId: string, workId: string): Promise<number> {
    const rows = await this.db
      .select({ id: mediaFiles.id })
      .from(mediaFiles)
      .where(
        and(
          eq(mediaFiles.tenantId, tenantId),
          eq(mediaFiles.workId, workId),
          eq(mediaFiles.status, 'uploaded'),
        ),
      );
    return rows.length;
  }

  /**
   * Marks every file of a work deleted (before the work itself goes) and
   * returns them, so the caller can remove the objects from storage.
   */
  async markDeletedForWork(
    tenantId: string,
    workId: string,
  ): Promise<Array<{ id: string; objectKey: string }>> {
    return this.db
      .update(mediaFiles)
      .set({ status: 'deleted', deletedAt: new Date() })
      .where(
        and(
          eq(mediaFiles.tenantId, tenantId),
          eq(mediaFiles.workId, workId),
          inArray(mediaFiles.status, ['pending', 'uploaded']),
        ),
      )
      .returning({ id: mediaFiles.id, objectKey: mediaFiles.objectKey });
  }

  /** Usernames of the given uploaders (user IDs), for showing who added a file. */
  async uploaderNames(userIds: string[]): Promise<Map<string, string>> {
    const ids = [...new Set(userIds)].filter((id) => UUID.test(id));
    if (ids.length === 0) return new Map();
    const rows = await this.db
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(inArray(users.id, ids));
    return new Map(rows.map((r) => [r.id, r.username]));
  }

  async markUploaded(
    tenantId: string,
    id: string,
    sizeBytes: number,
  ): Promise<void> {
    await this.db
      .update(mediaFiles)
      .set({ status: 'uploaded', sizeBytes })
      .where(and(eq(mediaFiles.tenantId, tenantId), eq(mediaFiles.id, id)));
  }

  async markDeleted(tenantId: string, id: string): Promise<void> {
    await this.db
      .update(mediaFiles)
      .set({ status: 'deleted', deletedAt: new Date() })
      .where(and(eq(mediaFiles.tenantId, tenantId), eq(mediaFiles.id, id)));
  }
}
