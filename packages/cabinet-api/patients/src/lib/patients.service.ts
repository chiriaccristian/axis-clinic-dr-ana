import { AuditRepository, patients, type Db } from '@org/cabinet-api-data';
import type {
  Patient,
  PatientInput,
  PatientSummary,
} from '@org/cabinet-models';
import { and, arrayContains, desc, eq, inArray, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { PatientCrypto } from './patient-crypto';

/** Who acts, for the tenant filter and the audit log. */
export interface Actor {
  tenantId: string;
  userId: string;
}

/** Lists show at most this many patients. */
export const LIST_LIMIT = 50;

type Row = typeof patients.$inferSelect;

const byName = (a: PatientSummary, b: PatientSummary) =>
  a.lastName.localeCompare(b.lastName, 'ro') ||
  a.firstName.localeCompare(b.firstName, 'ro');

/**
 * Patient records of one practice. Data is decrypted only here, in
 * memory; reads, creations and changes of a record are audited.
 */
export class PatientsService {
  private readonly audit: AuditRepository;

  constructor(
    private readonly db: Db,
    private readonly crypto: PatientCrypto,
  ) {
    this.audit = new AuditRepository(db);
  }

  private toPatient(row: Row): Patient {
    return {
      id: row.id,
      ...this.crypto.decrypt(row.data, row.tenantId, row.id),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toSummary(row: Row): PatientSummary {
    const { lastName, firstName, phone, birthDate } = this.crypto.decrypt(
      row.data,
      row.tenantId,
      row.id,
    );
    return { id: row.id, lastName, firstName, phone, birthDate };
  }

  /**
   * Without a query: the patients changed last. With one: those whose
   * names start with every word typed, or with that phone number.
   */
  async list(tenantId: string, query = ''): Promise<PatientSummary[]> {
    const text = query.trim();
    if (text === '') {
      const rows = await this.db
        .select()
        .from(patients)
        .where(eq(patients.tenantId, tenantId))
        .orderBy(desc(patients.updatedAt))
        .limit(LIST_LIMIT);
      return rows.map((row) => this.toSummary(row));
    }
    const hashes = this.crypto.queryHashes(text, tenantId);
    if (hashes.length === 0) return [];
    const rows = await this.db
      .select()
      .from(patients)
      .where(
        and(
          eq(patients.tenantId, tenantId),
          arrayContains(patients.search, hashes),
        ),
      )
      .limit(LIST_LIMIT);
    return rows.map((row) => this.toSummary(row)).sort(byName);
  }

  /** Names of the given patients of one practice, for the agenda. */
  async names(
    tenantId: string,
    ids: string[],
  ): Promise<Map<string, PatientSummary>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.db
      .select()
      .from(patients)
      .where(
        and(eq(patients.tenantId, tenantId), inArray(patients.id, unique)),
      );
    return new Map(rows.map((row) => [row.id, this.toSummary(row)]));
  }

  /** Whether the patient exists in this practice; no audit entry. */
  async exists(tenantId: string, id: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.tenantId, tenantId), eq(patients.id, id)));
    return Boolean(row);
  }

  /**
   * The paper photo consent date: null without consent, undefined when
   * the patient is not in this practice. No audit entry (no record shown).
   */
  async photoConsent(
    tenantId: string,
    id: string,
  ): Promise<string | null | undefined> {
    const [row] = await this.db
      .select()
      .from(patients)
      .where(and(eq(patients.tenantId, tenantId), eq(patients.id, id)));
    if (!row) return undefined;
    return this.crypto.decrypt(row.data, row.tenantId, row.id).photoConsentOn;
  }

  async get(actor: Actor, id: string): Promise<Patient | null> {
    const [row] = await this.db
      .select()
      .from(patients)
      .where(and(eq(patients.tenantId, actor.tenantId), eq(patients.id, id)));
    if (!row) return null;
    await this.record(actor, 'read', id);
    return this.toPatient(row);
  }

  async create(actor: Actor, input: PatientInput): Promise<Patient> {
    const id = randomUUID();
    const [row] = await this.db
      .insert(patients)
      .values({
        id,
        tenantId: actor.tenantId,
        data: this.crypto.encrypt(input, actor.tenantId, id),
        search: this.crypto.searchHashes(input, actor.tenantId),
        createdBy: actor.userId,
      })
      .returning();
    await this.record(actor, 'create', id);
    return this.toPatient(row);
  }

  async update(
    actor: Actor,
    id: string,
    input: PatientInput,
  ): Promise<Patient | null> {
    const [row] = await this.db
      .update(patients)
      .set({
        data: this.crypto.encrypt(input, actor.tenantId, id),
        search: this.crypto.searchHashes(input, actor.tenantId),
        updatedAt: sql`now()`,
      })
      .where(and(eq(patients.tenantId, actor.tenantId), eq(patients.id, id)))
      .returning();
    if (!row) return null;
    await this.record(actor, 'update', id);
    return this.toPatient(row);
  }

  private record(
    actor: Actor,
    action: 'read' | 'create' | 'update',
    id: string,
  ) {
    return this.audit.record({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      action,
      entityType: 'patient',
      entityId: id,
    });
  }
}
