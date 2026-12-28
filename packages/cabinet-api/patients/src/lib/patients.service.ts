import { HttpError } from '@org/cabinet-api-core';
import {
  appointments,
  AuditRepository,
  consentDocuments,
  patientPhotos,
  patients,
  tenants,
  type Db,
} from '@org/cabinet-api-data';
import type {
  Patient,
  PatientHistoryCounts,
  PatientInput,
  PatientSummary,
} from '@org/cabinet-models';
import {
  and,
  arrayContains,
  count,
  desc,
  eq,
  inArray,
  ne,
  sql,
} from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { PatientCrypto } from './patient-crypto';

/** Who acts, for the tenant filter and the audit log. */
export interface Actor {
  tenantId: string;
  userId: string;
}

/**
 * Removes stored files (the photo bucket) by their paths, which hold ids
 * only. Must succeed for paths already gone.
 */
export type RemoveFiles = (paths: string[]) => Promise<void>;

/** Without a photo bucket no photo can exist, so there is nothing to remove. */
const noFileStore: RemoveFiles = async (paths) => {
  if (paths.length > 0)
    throw new HttpError(503, 'photos_unavailable', 'Photos unavailable');
};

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
    private readonly removeFiles: RemoveFiles = noFileStore,
  ) {
    this.audit = new AuditRepository(db);
  }

  private toPatient(row: Row): Patient {
    return {
      id: row.id,
      number: row.number,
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

  async get(actor: Actor, id: string): Promise<Patient | null> {
    const [row] = await this.db
      .select()
      .from(patients)
      .where(and(eq(patients.tenantId, actor.tenantId), eq(patients.id, id)));
    if (!row) return null;
    await this.record(actor, 'read', id);
    return this.toPatient(row);
  }

  /**
   * Creates a record with the practice's next patient number. The counter
   * row stays locked until the insert is done, so two records created at
   * once never share a number, and numbers are never reused.
   */
  async create(actor: Actor, input: PatientInput): Promise<Patient> {
    const id = randomUUID();
    const row = await this.db.transaction(async (tx) => {
      const [counter] = await tx
        .update(tenants)
        .set({ nextPatientNumber: sql`${tenants.nextPatientNumber} + 1` })
        .where(eq(tenants.id, actor.tenantId))
        .returning({ next: tenants.nextPatientNumber });
      const [created] = await tx
        .insert(patients)
        .values({
          id,
          tenantId: actor.tenantId,
          number: counter.next - 1,
          data: this.crypto.encrypt(input, actor.tenantId, id),
          search: this.crypto.searchHashes(input, actor.tenantId),
          createdBy: actor.userId,
        })
        .returning();
      return created;
    });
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

  /**
   * Changes only the medical notes, e.g. with what a signed form adds.
   * `change` gets the current notes and returns the new ones, or null to
   * leave them; the row stays locked meanwhile, so two forms signed at
   * once both get in. False when the patient is not in this practice.
   */
  async changeMedicalNotes(
    actor: Actor,
    id: string,
    change: (notes: string | null) => string | null,
  ): Promise<boolean> {
    const where = and(
      eq(patients.tenantId, actor.tenantId),
      eq(patients.id, id),
    );
    const changed = await this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(patients).where(where).for('update');
      if (!row) return null;
      const record = this.crypto.decrypt(row.data, row.tenantId, row.id);
      const medicalNotes = change(record.medicalNotes);
      if (medicalNotes === null) return false;
      await tx
        .update(patients)
        .set({
          data: this.crypto.encrypt(
            { ...record, medicalNotes },
            row.tenantId,
            row.id,
          ),
          updatedAt: sql`now()`,
        })
        .where(where);
      return true;
    });
    if (changed === null) return false;
    if (changed) await this.record(actor, 'update', id);
    return true;
  }

  /** How much history a deletion would take; null outside this practice. */
  async historyCounts(
    tenantId: string,
    id: string,
  ): Promise<PatientHistoryCounts | null> {
    if (!(await this.exists(tenantId, id))) return null;
    const [[visits], [photos], [consents], [signed]] = await Promise.all([
      this.db
        .select({ n: count() })
        .from(appointments)
        .where(
          and(
            eq(appointments.tenantId, tenantId),
            eq(appointments.patientId, id),
          ),
        ),
      this.db
        .select({ n: count() })
        .from(patientPhotos)
        .where(
          and(
            eq(patientPhotos.tenantId, tenantId),
            eq(patientPhotos.patientId, id),
          ),
        ),
      this.db
        .select({ n: count() })
        .from(consentDocuments)
        .where(
          and(
            eq(consentDocuments.tenantId, tenantId),
            eq(consentDocuments.patientId, id),
          ),
        ),
      this.db
        .select({ n: count() })
        .from(consentDocuments)
        .where(
          and(
            eq(consentDocuments.tenantId, tenantId),
            eq(consentDocuments.patientId, id),
            ne(consentDocuments.status, 'draft'),
          ),
        ),
    ]);
    return {
      appointments: visits.n,
      photos: photos.n,
      consents: consents.n,
      signedConsents: signed.n,
    };
  }

  /**
   * Deletes the patient with the whole history: photo files first (so no
   * image outlives its row; removal is idempotent, so a failed attempt can
   * be repeated), then in one transaction the consent forms with their
   * signatures, the photo rows, the appointments (recalls derive from them)
   * and the record. Money entries are not linked to patients and stay.
   * The audit log keeps ids only, so it keeps the deletion entry too.
   * False when the patient is not in this practice.
   */
  async remove(actor: Actor, id: string): Promise<boolean> {
    const { tenantId } = actor;
    if (!(await this.exists(tenantId, id))) return false;
    const files = await this.db
      .select({ path: patientPhotos.objectPath })
      .from(patientPhotos)
      .where(
        and(
          eq(patientPhotos.tenantId, tenantId),
          eq(patientPhotos.patientId, id),
        ),
      );
    await this.removeFiles(files.map((file) => file.path));
    await this.db.transaction(async (tx) => {
      await tx
        .delete(consentDocuments)
        .where(
          and(
            eq(consentDocuments.tenantId, tenantId),
            eq(consentDocuments.patientId, id),
          ),
        );
      await tx
        .delete(patientPhotos)
        .where(
          and(
            eq(patientPhotos.tenantId, tenantId),
            eq(patientPhotos.patientId, id),
          ),
        );
      await tx
        .delete(appointments)
        .where(
          and(
            eq(appointments.tenantId, tenantId),
            eq(appointments.patientId, id),
          ),
        );
      await tx
        .delete(patients)
        .where(and(eq(patients.tenantId, tenantId), eq(patients.id, id)));
    });
    await this.record(actor, 'delete', id);
    return true;
  }

  private record(
    actor: Actor,
    action: 'read' | 'create' | 'update' | 'delete',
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
