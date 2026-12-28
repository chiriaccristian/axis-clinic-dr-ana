import { HttpError } from '@org/cabinet-api-core';
import {
  AuditRepository,
  consentDocuments,
  consentRecommendationImages,
  consentSignatures,
  consentTemplates,
  consentTemplateVersions,
  patients,
  type Db,
} from '@org/cabinet-api-data';
import type { PatientsService } from '@org/cabinet-api-patients';
import {
  allowsPublishing,
  dateKey,
  isRefused,
  medicalNoteTexts,
  missingAnswers,
  parseConsentAnswers,
  prefillAnswers,
  recordCode,
  signatureBlocks,
  type ConsentAnswers,
  type ConsentDocument,
  type ConsentDocumentSummary,
  type ConsentStage,
  type ConsentSection,
  type ConsentStatus,
  type ConsentTemplateBody,
  type ImageConsent,
  type Role,
  withFormNotes,
} from '@org/cabinet-models';
import { and, asc, desc, eq, isNotNull, isNull, max } from 'drizzle-orm';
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

function sectionOf(
  body: ConsentTemplateBody,
  blockId: string,
): ConsentSection | undefined {
  return body.sections.find((s) => s.blocks.some((b) => b.id === blockId));
}

/** Whether `by` has signed a place in this section. */
function signedIn(
  document: ConsentDocument,
  section: ConsentSection | undefined,
  by: 'patient' | 'doctor',
): boolean {
  return Boolean(
    section?.blocks.some(
      (b) =>
        b.type === 'signature' &&
        b.by === by &&
        document.signatures.some((s) => s.blockId === b.id),
    ),
  );
}

/** Required answers of one section still empty, for one side. */
function missingInSection(
  document: ConsentDocument,
  section: ConsentSection,
  stage: ConsentStage,
  by: 'patient' | 'doctor',
): string[] {
  return missingAnswers({ sections: [section] }, document.answers, stage, by);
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
        patientNumber: patients.number,
        sheet: consentRecommendationImages.templateId,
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
      .innerJoin(patients, eq(patients.id, consentDocuments.patientId))
      .leftJoin(
        consentRecommendationImages,
        eq(consentRecommendationImages.templateId, consentTemplates.id),
      )
      .where(
        and(
          eq(consentDocuments.tenantId, actor.tenantId),
          eq(consentDocuments.patientId, patientId),
        ),
      )
      .orderBy(desc(consentDocuments.createdAt));
    return rows.map(({ doc, version, name, patientNumber, sheet }) => ({
      id: doc.id,
      code: recordCode(patientNumber, doc.sequence),
      templateName: name,
      version: version.version,
      status: doc.status,
      createdAt: doc.createdAt.toISOString(),
      signedAt: doc.signedAt?.toISOString() ?? null,
      completedAt: doc.completedAt?.toISOString() ?? null,
      hasRecommendations:
        doc.status === 'completed' &&
        !!sheet &&
        !!(version.body as ConsentTemplateBody).recommendations,
    }));
  }

  /**
   * Whether the patient's images may be published, from the newest form
   * whose consent part is signed and that asks the image-use question.
   * null when no such form exists yet; undefined for an unknown patient.
   * Audited as a read of the form the answer comes from.
   */
  async imageConsent(
    actor: ConsentActor,
    patientId: string,
  ): Promise<ImageConsent | null | undefined> {
    if (!(await this.patients.exists(actor.tenantId, patientId)))
      return undefined;
    const rows = await this.db
      .select({
        doc: consentDocuments,
        body: consentTemplateVersions.body,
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
          // Set once the consent part is signed (signed, refused, completed).
          isNotNull(consentDocuments.signedAt),
        ),
      )
      .orderBy(
        desc(consentDocuments.signedAt),
        desc(consentDocuments.createdAt),
      );
    for (const { doc, body, name } of rows) {
      const answers = JSON.parse(
        this.crypto.open(doc.answers, this.binding(actor.tenantId, doc.id)),
      ) as ConsentAnswers;
      const allowed = allowsPublishing(body as ConsentTemplateBody, answers);
      if (allowed === null) continue;
      await this.record(actor, 'read', doc.id);
      return {
        allowed,
        documentId: doc.id,
        templateName: name,
        signedAt: (doc.signedAt as Date).toISOString(),
      };
    }
    return null;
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
    const id = randomUUID();
    // The patient's row stays locked while the next sequence is taken, so
    // two forms started at once never get the same code.
    await this.db.transaction(async (tx) => {
      await tx
        .select({ id: patients.id })
        .from(patients)
        .where(
          and(
            eq(patients.tenantId, actor.tenantId),
            eq(patients.id, patientId),
          ),
        )
        .for('update');
      const [last] = await tx
        .select({ sequence: max(consentDocuments.sequence) })
        .from(consentDocuments)
        .where(
          and(
            eq(consentDocuments.tenantId, actor.tenantId),
            eq(consentDocuments.patientId, patientId),
          ),
        );
      const sequence = (last?.sequence ?? 0) + 1;
      const answers = prefillAnswers(
        version.version.body as ConsentTemplateBody,
        {
          name: `${patient.lastName} ${patient.firstName}`,
          birthDate: patient.birthDate,
          address: patient.address,
          today: today(this.now()),
          code: recordCode(patient.number, sequence),
        },
      );
      await tx.insert(consentDocuments).values({
        id,
        tenantId: actor.tenantId,
        patientId,
        templateVersionId: version.version.id,
        sequence,
        answers: this.crypto.seal(
          JSON.stringify(answers),
          this.binding(actor.tenantId, id),
        ),
        createdBy: actor.userId,
      });
    });
    await this.record(actor, 'create', id);
    return this.load(actor, id);
  }

  /** How the patient is greeted in e-mails (read audited on the patient). */
  async patientFirstName(
    actor: ConsentActor,
    document: ConsentDocument,
  ): Promise<string | null> {
    return (
      (await this.patients.get(actor, document.patientId))?.firstName ?? null
    );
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
    // The patient's answers on a page lock once the patient signed that
    // page; the doctor's stay open until she signs, which ends the stage.
    for (const blockId of Object.keys(parsed.value)) {
      const section = sectionOf(document.body, blockId);
      const block = section?.blocks.find((b) => b.id === blockId);
      if (
        block &&
        'by' in block &&
        block.by === 'patient' &&
        signedIn(document, section, 'patient')
      )
        throw conflict('consent_locked');
    }
    const answers: ConsentAnswers = { ...document.answers, ...parsed.value };
    await this.writeAnswers(actor, id, answers);
    await this.record(actor, 'update', id);
    return this.load(actor, id);
  }

  /**
   * The patient signs one place with a drawing. It needs the patient's
   * required answers on that page (section) only, so each form is signed
   * as it is read.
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
    if (block.by !== 'patient')
      throw new HttpError(400, 'invalid_signature_block', 'Doctor signs once');
    if (openStage(document.status) !== block.stage)
      throw conflict('consent_locked');
    if (document.signatures.some((s) => s.blockId === blockId))
      throw conflict('already_signed');
    if (!image) throw new HttpError(400, 'invalid_signature', 'Invalid');
    const section = sectionOf(document.body, blockId);
    if (
      section &&
      missingInSection(document, section, block.stage, 'patient').length
    )
      throw conflict('answers_missing');
    await this.insertSignature(actor, id, blockId, 'patient', image);
    await this.record(actor, 'update', id);
    return this.load(actor, id);
  }

  /**
   * The doctor signs the open stage once: her saved signature goes on every
   * doctor place of the stage. It needs every required answer and every
   * patient signature of the stage, and it closes the stage: the consent
   * becomes signed (or refused), the post-procedure sheet completed.
   */
  async signAsDoctor(
    actor: ConsentActor,
    id: string,
  ): Promise<ConsentDocument | null> {
    const document = await this.load(actor, id);
    if (!document) return null;
    const stage = openStage(document.status);
    if (!stage) throw conflict('consent_locked');
    if (actor.role !== 'owner')
      throw new HttpError(403, 'forbidden', 'Owner only');
    if (missingAnswers(document.body, document.answers, stage).length)
      throw conflict('answers_missing');
    const unsigned = (by: 'patient' | 'doctor') =>
      signatureBlocks(document.body).filter(
        (b) =>
          b.stage === stage &&
          b.by === by &&
          !document.signatures.some((s) => s.blockId === b.id),
      );
    if (unsigned('patient').length) throw conflict('patient_signature_missing');
    const saved = await this.signatures.get(actor);
    if (!saved.image) throw conflict('doctor_signature_missing');
    for (const block of unsigned('doctor'))
      await this.insertSignature(actor, id, block.id, 'doctor', saved.image);
    await this.close(actor, id, stage);
    await this.record(actor, 'update', id);
    await this.copyToMedicalNotes(actor, document, stage);
    return this.load(actor, id);
  }

  /**
   * Once a stage is signed, the fields the form marks (allergies and
   * treatments, the doctor's details under a "DA", her observations) go
   * into the patient's medical notes under the date, newest on top; what
   * the notes held stays. Also for a refused
   * consent: what the patient declared is still true.
   */
  private async copyToMedicalNotes(
    actor: ConsentActor,
    document: ConsentDocument,
    stage: ConsentStage,
  ) {
    const texts = medicalNoteTexts(document.body, document.answers, stage);
    if (texts.length === 0) return;
    const date = today(this.now());
    await this.patients.changeMedicalNotes(actor, document.patientId, (notes) =>
      withFormNotes(notes, date, texts),
    );
  }

  private async insertSignature(
    actor: ConsentActor,
    id: string,
    blockId: string,
    role: 'patient' | 'doctor',
    image: string,
  ) {
    await this.db.insert(consentSignatures).values({
      tenantId: actor.tenantId,
      documentId: id,
      blockId,
      role,
      userId: actor.userId,
      image: this.crypto.seal(
        image,
        this.signatureBinding(actor.tenantId, id, blockId),
      ),
    });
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
  private async close(actor: ConsentActor, id: string, stage: ConsentStage) {
    const document = await this.load(actor, id);
    if (!document) return;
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
      .where(this.match(actor, id));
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
        patientNumber: patients.number,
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
      .innerJoin(patients, eq(patients.id, consentDocuments.patientId))
      .where(
        and(
          eq(consentDocuments.tenantId, actor.tenantId),
          eq(consentDocuments.id, id),
        ),
      );
    if (!row) return null;
    const { doc, version, name, patientNumber } = row;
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
      code: recordCode(patientNumber, doc.sequence),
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
