import { and, asc, eq } from 'drizzle-orm';
import type { Db } from './db';
import { auditLog } from './schema';

export type AuditAction = 'create' | 'read' | 'update' | 'delete' | 'export';

/** The kinds of records whose access is audited; more come with each domain. */
export type AuditEntityType =
  | 'tenant'
  | 'patient'
  | 'appointment'
  | 'money_entry'
  | 'photo'
  | 'signature'
  | 'consent_template'
  | 'consent'
  | 'passkey';

export interface AuditEntry {
  tenantId: string;
  actorId: string;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
}

export interface AuditRecord extends AuditEntry {
  at: Date;
}

export class AuditRepository {
  constructor(private readonly db: Db) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.db.insert(auditLog).values(entry);
  }

  /** The history of one record, oldest first, within one practice. */
  async history(
    tenantId: string,
    entityType: AuditEntityType,
    entityId: string,
  ): Promise<AuditRecord[]> {
    const rows = await this.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.tenantId, tenantId),
          eq(auditLog.entityType, entityType),
          eq(auditLog.entityId, entityId),
        ),
      )
      .orderBy(asc(auditLog.id));
    return rows.map((row) => ({
      tenantId: row.tenantId,
      actorId: row.actorId,
      action: row.action as AuditAction,
      entityType: row.entityType as AuditEntityType,
      entityId: row.entityId,
      at: row.at,
    }));
  }
}
