import { HttpError } from '@org/cabinet-api-core';
import {
  AuditRepository,
  consentDocuments,
  consentSignatures,
  consentTemplates,
  consentTemplateVersions,
  type Db,
} from '@org/cabinet-api-data';
import type { PatientsService } from '@org/cabinet-api-patients';
import {
  dateKey,
  isRefused,
  missingAnswers,
  parseConsentAnswers,
  prefillAnswers,
  signatureBlocks,
  type ConsentAnswers,
  type ConsentDocument,
  type ConsentDocumentSummary,
  type ConsentStage,
  type ConsentStatus,
  type ConsentTemplateBody,
  type Role,
} from '@org/cabinet-models';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { ConsentCrypto } from './consent-crypto';
import type { SignaturesService } from './signatures.service';

/** Who acts; the role decides who may sign as the doctor. */
export interface ConsentActor {
  tenantId: string;
  userId: string;
  role: Role;
}

const conflict = (code: string) => new HttpError(409, code, 'Not allowed now');

/** "2026-12-27" in Bucharest → "27.12.2026". */
function today(now: Date): string {
  const [y, m, d] = dateKey(now).split('-');
  return `${d}.${m}.${y}`;
}

/** Which stage a status still takes answers and signatures for. */
function openStage(status: ConsentStatus): ConsentStage | null {
  return status === 'draft' ? 'before' : status === 'signed' ? 'after' : null;
}

/**
 * Consent forms filled for patients. A document follows its template
 * version: before the procedure the patient answers and signs, then the
 * doctor; after it, the post-procedure sheet. Answers and signatures are
 * sealed; every read and change is audited (ids only).
 */
export class DocumentsService {
  private readonly audit: AuditRepository;

  constructor(
    private readonly db: Db,
    private readonly crypto: ConsentCrypto,
    private readonly patients: PatientsService,
    private readonly signatures: SignaturesService,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.audit = new AuditRepository(db);
  }

  private binding(tenantId: string, id: string) {
    return `consent:${tenantId}:${id}`;
  }

  private copyBinding(tenantId: string, id: string) {
    return `consent-copy:${tenantId}:${id}`;
  }

  private signatureBinding(tenantId: string, id: string, blockId: string) {
    return `consent-signature:${tenantId}:${id}:${blockId}`;
  }

  /** Newest first; null when the patient is not in this practice. */
  async list(
    actor: ConsentActor,
    patientId: string,
  ): Promise<ConsentDocumentSummary[] | null> {
    if (!(await this.patients.exists(actor.tenantId, patientId))) return null;
    const rows = await this.db
      .select({
        doc: consentDocuments,
        version: consentTemplateVersions,
        name: consentTemplates.name,
      })
      .from(consentDocuments)
      .innerJoin(
        consentTemplateVersions,
        eq(consentTemplateVersions.id, consentDocuments.templateVersionId),
      )
      .innerJoin(
        consentTemplates,
        eq(consentTemplates.id, consentTemplateVersions.templateId),
      )
      .where(
        and(
          eq(consentDocuments.tenantId, actor.tenantId),
          eq(consentDocuments.patientId, patientId),
        ),
      )
      .orderBy(desc(consentDocuments.createdAt));
    return rows.map(({ doc, version, name }) => ({
      id: doc.id,
      templateName: name,
      version: version.version,
      status: doc.status,
      createdAt: doc.createdAt.toISOString(),
      signedAt: doc.signedAt?.toISOString() ?? null,
      completedAt: doc.completedAt?.toISOString() ?? null,
    }));
  }

  /** Starts a form on the latest version of an active template. */
  async create(
    actor: ConsentActor,
    patientId: string,
    templateId: string,
  ): Promise<ConsentDocument | null> {
    const patient = await this.patients.get(actor, patientId);
    if (!patient) return null;
    const [version] = await this.db
      .select({ version: consentTemplateVersions })
      .from(consentTemplateVersions)
      .innerJoin(
        consentTemplates,
        eq(consentTemplates.id, consentTemplateVersions.templateId),
      )
      .where(
        and(
          eq(consentTemplates.tenantId, actor.tenantId),
          eq(consentTemplates.id, templateId),
          eq(consentTemplates.active, true),
        ),
      )
      .orderBy(desc(consentTemplateVersions.version))
      .limit(1);
    if (!version) throw new HttpError(404, 'template_not_found', 'Not found');
    const answers = prefillAnswers(
      version.version.body as ConsentTemplateBody,
      {
        name: `${patient.lastName} ${patient.firstName}`,
        birthDate: patient.birthDate,
        address: patient.address,
        today: today(this.now()),
      },
    );
    const id = randomUUID();
    await this.db.insert(consentDocuments).values({
      id,
      tenantId: actor.tenantId,
      patientId,
      templateVersionId: version.version.id,
      answers: this.crypto.seal(
        JSON.stringify(answers),
        this.binding(actor.tenantId, id),
      ),
      createdBy: actor.userId,
    });
    await this.record(actor, 'create', id);
    return this.load(actor, id);
  }

  async get(actor: ConsentActor, id: string): Promise<ConsentDocument | null> {
    const document = await this.load(actor, id);
    if (document) await this.record(actor, 'read', id);
    return document;
  }

  /**
   * Saves answers of the open stage. A side's answers lock once that side
   * has signed the stage, so nobody changes what someone already signed.
   */
  async saveAnswers(
    actor: ConsentActor,
    id: string,
    stage: ConsentStage,
    input: unknown,
  ): Promise<ConsentDocument | null> {
    const document = await this.load(actor, id);
    if (!document) return null;
    if (openStage(document.status) !== stage) throw conflict('consent_locked');
    const parsed = parseConsentAnswers(document.body, stage, input);
    if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
    const signedBy = new Set(
      signatureBlocks(document.body)
        .filter(
          (b) =>
            b.stage === stage &&
            document.signatures.some((s) => s.blockId === b.id),
        )
        .map((b) => b.by),
    );
    const byId = new Map(
      document.body.sections
        .flatMap((s) => s.blocks)
        .map((b) => [b.id, b] as const),
    );
    for (const blockId of Object.keys(parsed.value)) {
      const block = byId.get(blockId);
      if (block && 'by' in block && signedBy.has(block.by))
        throw conflict('consent_locked');
    }
    const answers: ConsentAnswers = { ...document.answers, ...parsed.value };
    await this.writeAnswers(actor, id, answers);
    await this.record(actor, 'update', id);
    return this.load(actor, id);
  }

  /**
   * Signs one signature block. The patient signs with a drawn image; the
   * doctor's block takes the owner's saved signature. Signing needs the
   * required answers of that side (the doctor: of both sides) and, for the
   * doctor, the patient's signatures of the stage first.
   */
  async sign(
    actor: ConsentActor,
    id: string,
    blockId: string,
    image: string | null,
  ): Promise<ConsentDocument | null> {
    const document = await this.load(actor, id);
    if (!document) return null;
    const block = signatureBlocks(document.body).find((b) => b.id === blockId);
    if (!block) throw new HttpError(400, 'invalid_signature_block', 'Invalid');
    if (openStage(document.status) !== block.stage)
      throw conflict('consent_locked');
    if (document.signatures.some((s) => s.blockId === blockId))
      throw conflict('already_signed');

    const stage = block.stage;
    if (block.by === 'patient') {
      if (!image) throw new HttpError(400, 'invalid_signature', 'Invalid');
      if (
        missingAnswers(document.body, document.answers, stage, 'patient').length
      )
        throw conflict('answers_missing');
    } else {
      if (actor.role !== 'owner')
        throw new HttpError(403, 'forbidden', 'Owner only');
      if (missingAnswers(document.body, document.answers, stage).length)
        throw conflict('answers_missing');
      const patientUnsigned = signatureBlocks(document.body).some(
        (b) =>
          b.stage === stage &&
          b.by === 'patient' &&
          !document.signatures.some((s) => s.blockId === b.id),
      );
      if (patientUnsigned) throw conflict('patient_signature_missing');
      const saved = await this.signatures.get(actor);
      if (!saved.image) throw conflict('doctor_signature_missing');
      image = saved.image;
    }

    await this.db.insert(consentSignatures).values({
      tenantId: actor.tenantId,
      documentId: id,
      blockId,
      role: block.by,
      userId: actor.userId,
      image: this.crypto.seal(
        image,
        this.signatureBinding(actor.tenantId, id, blockId),
      ),
    });
    await this.advance(actor, id, stage);
    await this.record(actor, 'update', id);
    return this.load(actor, id);
  }

  /** The drawn signatures, for the PDF; null when not found. */
  async signatureImages(
    actor: ConsentActor,
    id: string,
  ): Promise<Map<string, string> | null> {
    const document = await this.load(actor, id);
    if (!document) return null;
    const rows = await this.db
      .select()
      .from(consentSignatures)
      .where(
        and(
          eq(consentSignatures.tenantId, actor.tenantId),
          eq(consentSignatures.documentId, id),
        ),
      );
    return new Map(
      rows.map((row) => [
        row.blockId,
        this.crypto.open(
          row.image,
          this.signatureBinding(actor.tenantId, id, row.blockId),
        ),
      ]),
    );
  }

  /** Throws away a form nobody has signed yet. */
  /**
   * Where the patient wants the signed copy (confirmed on the tablet), or
   * null for no copy. Fixed once the copy has gone out.
   */
  async setCopyEmail(
    actor: ConsentActor,
    id: string,
    email: string | null,
  ): Promise<ConsentDocument | null> {
    const document = await this.load(actor, id);
    if (!document) return null;
    if (document.copySentAt) throw conflict('copy_already_sent');
    await this.db
      .update(consentDocuments)
      .set({
        copyEmail: email
          ? this.crypto.seal(email, this.copyBinding(actor.tenantId, id))
          : null,
      })
      .where(this.match(actor, id));
    await this.record(actor, 'update', id);
    return this.load(actor, id);
  }

  /**
   * Marks the copy as going out, unless it already went: true for the one
   * caller that may send it. `releaseCopy` undoes it when sending fails.
   */
  async claimCopy(actor: ConsentActor, id: string): Promise<boolean> {
    const rows = await this.db
      .update(consentDocuments)
      .set({ copySentAt: this.now() })
      .where(and(this.match(actor, id), isNull(consentDocuments.copySentAt)))
      .returning({ id: consentDocuments.id });
    return rows.length === 1;
  }

  async releaseCopy(actor: ConsentActor, id: string): Promise<void> {
    await this.db
      .update(consentDocuments)
      .set({ copySentAt: null })
      .where(this.match(actor, id));
  }

  private match(actor: ConsentActor, id: string) {
    return and(
      eq(consentDocuments.tenantId, actor.tenantId),
      eq(consentDocuments.id, id),
    );
  }

  async discard(actor: ConsentActor, id: string): Promise<boolean> {
    const document = await this.load(actor, id);
    if (!document) return false;
    if (document.status !== 'draft' || document.signatures.length)
      throw conflict('consent_locked');
    await this.db
      .delete(consentDocuments)
      .where(
        and(
          eq(consentDocuments.tenantId, actor.tenantId),
          eq(consentDocuments.id, id),
        ),
      );
    await this.record(actor, 'delete', id);
    return true;
  }

  /** When every signature of the stage is there, the status moves on. */
  private async advance(actor: ConsentActor, id: string, stage: ConsentStage) {
    const document = await this.load(actor, id);
    if (!document) return;
    const done = signatureBlocks(document.body)
      .filter((b) => b.stage === stage)
      .every((b) => document.signatures.some((s) => s.blockId === b.id));
    if (!done) return;
    const at = this.now();
    const change =
      stage === 'after'
        ? { status: 'completed' as const, completedAt: at }
        : isRefused(document.body, document.answers)
          ? { status: 'refused' as const, signedAt: at }
          : { status: 'signed' as const, signedAt: at };
    await this.db
      .update(consentDocuments)
      .set(change)
      .where(
        and(
          eq(consentDocuments.tenantId, actor.tenantId),
          eq(consentDocuments.id, id),
        ),
      );
  }

  private async writeAnswers(
    actor: ConsentActor,
    id: string,
    answers: ConsentAnswers,
  ) {
    await this.db
      .update(consentDocuments)
      .set({
        answers: this.crypto.seal(
          JSON.stringify(answers),
          this.binding(actor.tenantId, id),
        ),
      })
      .where(
        and(
          eq(consentDocuments.tenantId, actor.tenantId),
          eq(consentDocuments.id, id),
        ),
      );
  }

  private async load(
    actor: ConsentActor,
    id: string,
  ): Promise<ConsentDocument | null> {
    const [row] = await this.db
      .select({
        doc: consentDocuments,
        version: consentTemplateVersions,
        name: consentTemplates.name,
      })
      .from(consentDocuments)
      .innerJoin(
        consentTemplateVersions,
        eq(consentTemplateVersions.id, consentDocuments.templateVersionId),
      )
      .innerJoin(
        consentTemplates,
        eq(consentTemplates.id, consentTemplateVersions.templateId),
      )
      .where(
        and(
          eq(consentDocuments.tenantId, actor.tenantId),
          eq(consentDocuments.id, id),
        ),
      );
    if (!row) return null;
    const { doc, version, name } = row;
    const signed = await this.db
      .select({
        blockId: consentSignatures.blockId,
        role: consentSignatures.role,
        signedAt: consentSignatures.signedAt,
      })
      .from(consentSignatures)
      .where(eq(consentSignatures.documentId, id))
      .orderBy(asc(consentSignatures.signedAt));
    return {
      id: doc.id,
      patientId: doc.patientId,
      templateId: version.templateId,
      templateName: name,
      version: version.version,
      sha256: version.sha256,
      status: doc.status,
      body: version.body as ConsentTemplateBody,
      answers: JSON.parse(
        this.crypto.open(doc.answers, this.binding(actor.tenantId, id)),
      ) as ConsentAnswers,
      signatures: signed.map((s) => ({
        blockId: s.blockId,
        role: s.role,
        signedAt: s.signedAt.toISOString(),
      })),
      createdAt: doc.createdAt.toISOString(),
      signedAt: doc.signedAt?.toISOString() ?? null,
      completedAt: doc.completedAt?.toISOString() ?? null,
      copyEmail: doc.copyEmail
        ? this.crypto.open(doc.copyEmail, this.copyBinding(actor.tenantId, id))
        : null,
      copySentAt: doc.copySentAt?.toISOString() ?? null,
    };
  }

  private record(
    actor: ConsentActor,
    action: 'create' | 'read' | 'update' | 'delete',
    entityId: string,
  ) {
    return this.audit.record({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      action,
      entityType: 'consent',
      entityId,
    });
  }
}
