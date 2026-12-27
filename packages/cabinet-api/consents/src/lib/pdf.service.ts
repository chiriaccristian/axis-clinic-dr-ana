import type { Catalog } from '@org/cabinet-api-catalog';
import { HttpError } from '@org/cabinet-api-core';
import { AuditRepository, type Db } from '@org/cabinet-api-data';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  renderConsentPdf,
  type ConsentFonts,
  type ConsentPdfPart,
} from './consent-pdf';
import type { ConsentActor, DocumentsService } from './documents.service';

/** Reads the two faces from a folder holding LiberationSans-*.ttf. */
export function readConsentFonts(folder: string): ConsentFonts {
  return {
    regular: readFileSync(join(folder, 'LiberationSans-Regular.ttf')),
    bold: readFileSync(join(folder, 'LiberationSans-Bold.ttf')),
  };
}

/** The signed form as a PDF, made from the sealed data when asked. */
export class ConsentPdfService {
  private readonly audit: AuditRepository;

  constructor(
    db: Db,
    private readonly documents: DocumentsService,
    private readonly catalog: Catalog,
    private readonly fonts: ConsentFonts,
  ) {
    this.audit = new AuditRepository(db);
  }

  /**
   * Null when not found. The consent exists once step 1 is signed, the
   * post-procedure sheet once it is signed too (409 before).
   */
  async render(
    actor: ConsentActor,
    id: string,
    part: ConsentPdfPart = 'consent',
  ): Promise<Uint8Array | null> {
    const document = await this.documents.get(actor, id);
    if (!document) return null;
    if (document.status === 'draft')
      throw new HttpError(409, 'consent_not_signed', 'Not signed yet');
    if (part === 'post' && document.status !== 'completed')
      throw new HttpError(409, 'post_not_signed', 'Not signed yet');
    const signatures = await this.documents.signatureImages(actor, id);
    const pdf = await renderConsentPdf(
      {
        document,
        practice: await this.catalog.profile(actor.tenantId),
        signatures: signatures ?? new Map(),
        part,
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
}
