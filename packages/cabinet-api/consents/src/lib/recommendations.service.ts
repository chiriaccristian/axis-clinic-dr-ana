import { HttpError } from '@org/cabinet-api-core';
import {
  AuditRepository,
  consentRecommendationImages,
  consentTemplates,
  type Db,
} from '@org/cabinet-api-data';
import {
  isRecommendationImageType,
  MAX_RECOMMENDATION_IMAGE_BYTES,
  type RecommendationImage,
  type RecommendationImageType,
} from '@org/cabinet-models';
import { and, eq } from 'drizzle-orm';
import { PDFDocument } from 'pdf-lib';
import type { ConsentFonts } from './consent-pdf';
import type { ConsentActor, DocumentsService } from './documents.service';
import { renderRecommendationPdf } from './recommendation-pdf';
import type { SignatureOwner } from './signatures.service';

export interface StoredRecommendationImage extends RecommendationImage {
  data: Uint8Array;
}

/**
 * A copy that starts at offset 0 of its own memory: pdf-lib reads a view's
 * whole underlying buffer, and Node hands out small Buffers from a pool.
 */
const own = (data: Uint8Array) => new Uint8Array(data);

/** Whether the bytes are a picture pdf-lib can place on a page. */
async function decodes(type: RecommendationImageType, data: Uint8Array) {
  const pdf = await PDFDocument.create();
  try {
    await (type === 'image/png'
      ? pdf.embedPng(own(data))
      : pdf.embedJpg(own(data)));
    return true;
  } catch {
    return false;
  }
}

/**
 * The pictures of the forms' recommendations sheets (Settings) and the
 * sheet filled in for a signed document. A picture holds the practice's
 * design only, no patient data; changes are audited on the form.
 */
export class RecommendationsService {
  private readonly audit: AuditRepository;

  constructor(
    private readonly db: Db,
    private readonly documents: DocumentsService,
    private readonly fonts: ConsentFonts,
  ) {
    this.audit = new AuditRepository(db);
  }

  /** The picture of a form of this practice; null when it has none. */
  async image(
    tenantId: string,
    templateId: string,
  ): Promise<StoredRecommendationImage | null> {
    const [row] = await this.db
      .select()
      .from(consentRecommendationImages)
      .where(
        and(
          eq(consentRecommendationImages.tenantId, tenantId),
          eq(consentRecommendationImages.templateId, templateId),
        ),
      );
    if (!row) return null;
    return {
      contentType: row.contentType as RecommendationImageType,
      sizeBytes: row.sizeBytes,
      updatedAt: row.updatedAt.toISOString(),
      data: own(Buffer.from(row.data, 'base64')),
    };
  }

  /** Puts (or replaces) a form's picture; null when the form is not found. */
  async setImage(
    actor: SignatureOwner,
    templateId: string,
    contentType: unknown,
    data: Uint8Array,
  ): Promise<RecommendationImage | null> {
    if (!isRecommendationImageType(contentType))
      throw new HttpError(415, 'invalid_image_type', 'JPEG or PNG only');
    if (data.length === 0 || data.length > MAX_RECOMMENDATION_IMAGE_BYTES)
      throw new HttpError(400, 'invalid_image_size', 'Invalid size');
    if (!(await this.owns(actor.tenantId, templateId))) return null;
    if (!(await decodes(contentType, data)))
      throw new HttpError(400, 'invalid_image', 'Not a readable picture');
    const values = {
      contentType,
      data: Buffer.from(data).toString('base64'),
      sizeBytes: data.length,
      updatedBy: actor.userId,
      updatedAt: new Date(),
    };
    await this.db
      .insert(consentRecommendationImages)
      .values({ templateId, tenantId: actor.tenantId, ...values })
      .onConflictDoUpdate({
        target: consentRecommendationImages.templateId,
        set: values,
      });
    await this.record(actor, templateId);
    return {
      contentType,
      sizeBytes: data.length,
      updatedAt: values.updatedAt.toISOString(),
    };
  }

  /** Takes a form's picture away: no sheet is sent with it any more. */
  async removeImage(actor: SignatureOwner, templateId: string) {
    if (!(await this.owns(actor.tenantId, templateId))) return false;
    await this.db
      .delete(consentRecommendationImages)
      .where(
        and(
          eq(consentRecommendationImages.tenantId, actor.tenantId),
          eq(consentRecommendationImages.templateId, templateId),
        ),
      );
    await this.record(actor, templateId);
    return true;
  }

  /**
   * The sheet filled in for a document, once its post-procedure sheet is
   * signed. Null when not found, or when its form has no layout or no
   * picture (then nothing is sent).
   */
  async render(actor: ConsentActor, id: string): Promise<Uint8Array | null> {
    const document = await this.documents.get(actor, id);
    if (!document) return null;
    if (document.status !== 'completed')
      throw new HttpError(409, 'post_not_signed', 'Not signed yet');
    const layout = document.body.recommendations;
    if (!layout) return null;
    const image = await this.image(actor.tenantId, document.templateId);
    if (!image) return null;
    const pdf = await renderRecommendationPdf(
      {
        document,
        layout,
        image,
        signatures:
          (await this.documents.signatureImages(actor, id)) ?? new Map(),
      },
      this.fonts,
    );
    await this.audit.record({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      action: 'export',
      entityType: 'consent',
      entityId: id,
    });
    return pdf;
  }

  private async owns(tenantId: string, templateId: string) {
    const [row] = await this.db
      .select({ id: consentTemplates.id })
      .from(consentTemplates)
      .where(
        and(
          eq(consentTemplates.tenantId, tenantId),
          eq(consentTemplates.id, templateId),
        ),
      );
    return !!row;
  }

  private record(actor: SignatureOwner, templateId: string) {
    return this.audit.record({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      action: 'update',
      entityType: 'consent_template',
      entityId: templateId,
    });
  }
}
