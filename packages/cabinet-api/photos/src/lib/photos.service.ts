import { HttpError } from '@org/cabinet-api-core';
import { AuditRepository, patientPhotos, type Db } from '@org/cabinet-api-data';
import type { Actor, PatientsService } from '@org/cabinet-api-patients';
import {
  MAX_PHOTOS_PER_PATIENT,
  type PatientPhoto,
  type PhotoType,
  type PhotoUpload,
  type PhotoUploadRequest,
} from '@org/cabinet-models';
import { and, count, desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { PhotoStorage } from './photo-storage';

type Row = typeof patientPhotos.$inferSelect;

const EXTENSION: Record<PhotoType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const notFound = () => new HttpError(404, 'not_found', 'Not found');

/**
 * Clinical photos of one practice's patients. Upload: request a signed
 * link, PUT the file there, confirm. Every view, upload and delete is
 * written to the audit log; object names hold ids only.
 */
export class PhotosService {
  private readonly audit: AuditRepository;

  constructor(
    private readonly db: Db,
    private readonly patients: PatientsService,
    private readonly storage: PhotoStorage,
  ) {
    this.audit = new AuditRepository(db);
  }

  /** Ready photos, newest first, each with a short-lived link. */
  async list(actor: Actor, patientId: string): Promise<PatientPhoto[]> {
    if (!(await this.patients.exists(actor.tenantId, patientId)))
      throw notFound();
    const rows = await this.db
      .select()
      .from(patientPhotos)
      .where(
        and(
          eq(patientPhotos.tenantId, actor.tenantId),
          eq(patientPhotos.patientId, patientId),
          eq(patientPhotos.status, 'ready'),
        ),
      )
      .orderBy(desc(patientPhotos.createdAt));
    const photos: PatientPhoto[] = [];
    for (const row of rows) {
      photos.push(await this.toPhoto(row));
      await this.record(actor, 'read', row.id);
    }
    return photos;
  }

  /** Only with the paper consent on file, and within the per-patient limit. */
  async requestUpload(
    actor: Actor,
    patientId: string,
    request: PhotoUploadRequest,
  ): Promise<PhotoUpload> {
    const consent = await this.patients.photoConsent(actor.tenantId, patientId);
    if (consent === undefined) throw notFound();
    if (consent === null)
      throw new HttpError(409, 'photo_consent_missing', 'No photo consent');
    const [{ total }] = await this.db
      .select({ total: count() })
      .from(patientPhotos)
      .where(
        and(
          eq(patientPhotos.tenantId, actor.tenantId),
          eq(patientPhotos.patientId, patientId),
        ),
      );
    if (total >= MAX_PHOTOS_PER_PATIENT)
      throw new HttpError(409, 'too_many_photos', 'Photo limit reached');

    const id = randomUUID();
    const objectPath = `${actor.tenantId}/${patientId}/${id}.${EXTENSION[request.contentType]}`;
    await this.db.insert(patientPhotos).values({
      id,
      tenantId: actor.tenantId,
      patientId,
      objectPath,
      contentType: request.contentType,
      sizeBytes: request.sizeBytes,
      createdBy: actor.userId,
    });
    return {
      id,
      uploadUrl: await this.storage.uploadUrl(objectPath, request.contentType),
    };
  }

  /** Checks the uploaded file against the request, then shows the photo. */
  async confirm(
    actor: Actor,
    patientId: string,
    id: string,
  ): Promise<PatientPhoto> {
    const row = await this.find(actor, patientId, id);
    if (row.status === 'ready') return this.toPhoto(row);
    const stored = await this.storage.stat(row.objectPath);
    if (!stored) throw new HttpError(400, 'upload_missing', 'Upload missing');
    if (
      stored.contentType !== row.contentType ||
      stored.sizeBytes > row.sizeBytes
    ) {
      await this.storage.remove(row.objectPath);
      await this.db.delete(patientPhotos).where(eq(patientPhotos.id, row.id));
      throw new HttpError(400, 'upload_invalid', 'Upload does not match');
    }
    const [ready] = await this.db
      .update(patientPhotos)
      .set({ status: 'ready', sizeBytes: stored.sizeBytes })
      .where(eq(patientPhotos.id, row.id))
      .returning();
    await this.record(actor, 'create', row.id);
    return this.toPhoto(ready);
  }

  /** Removes the file and its row. */
  async remove(actor: Actor, patientId: string, id: string): Promise<void> {
    const row = await this.find(actor, patientId, id);
    await this.storage.remove(row.objectPath);
    await this.db.delete(patientPhotos).where(eq(patientPhotos.id, row.id));
    await this.record(actor, 'delete', row.id);
  }

  private async find(actor: Actor, patientId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(patientPhotos)
      .where(
        and(
          eq(patientPhotos.tenantId, actor.tenantId),
          eq(patientPhotos.patientId, patientId),
          eq(patientPhotos.id, id),
        ),
      );
    if (!row) throw notFound();
    return row;
  }

  private async toPhoto(row: Row): Promise<PatientPhoto> {
    return {
      id: row.id,
      contentType: row.contentType as PhotoType,
      sizeBytes: row.sizeBytes,
      takenAt: row.createdAt.toISOString(),
      url: await this.storage.viewUrl(row.objectPath),
    };
  }

  private record(
    actor: Actor,
    action: 'read' | 'create' | 'delete',
    id: string,
  ) {
    return this.audit.record({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      action,
      entityType: 'photo',
      entityId: id,
    });
  }
}
