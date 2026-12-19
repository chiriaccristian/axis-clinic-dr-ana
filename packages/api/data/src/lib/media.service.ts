import { randomUUID } from 'node:crypto';
import { AuditRepository } from './audit.repository';
import type { Db } from './db';
import { NotFoundError, ValidationError } from './errors';
import {
  MediaRepository,
  type MediaFile,
  type MediaKind,
} from './media.repository';
import type { MediaStorage } from './media-storage';
import { ServicesRepository } from './services.repository';
import { WorksRepository } from './works.repository';

/** File types accepted for photos and documents of services and works. */
export const ALLOWED_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/pdf',
] as const;

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/** A file belongs to one service or to one work of the laboratory. */
export type UploadRequest = {
  kind: MediaKind;
  contentType: string;
} & ({ serviceId: string } | { workId: string });

/** Who is acting and for which laboratory; comes from the authenticated session. */
export interface Actor {
  tenantId: string;
  userId: string;
}

/**
 * Upload flow: requestUpload -> browser PUTs the file to the signed URL ->
 * confirmUpload. Object keys hold only IDs, never names.
 */
export class MediaService {
  private readonly media: MediaRepository;
  private readonly services: ServicesRepository;
  private readonly audit: AuditRepository;

  constructor(
    private readonly db: Db,
    private readonly storage: MediaStorage,
  ) {
    this.media = new MediaRepository(db);
    this.services = new ServicesRepository(db);
    this.audit = new AuditRepository(db);
  }

  async requestUpload(
    actor: Actor,
    input: UploadRequest,
  ): Promise<{ media: MediaFile; uploadUrl: string }> {
    if (
      !(ALLOWED_CONTENT_TYPES as readonly string[]).includes(input.contentType)
    ) {
      throw new ValidationError('unsupported_content_type');
    }
    const id = randomUUID();
    const owner = await this.owner(actor.tenantId, input);
    const media = await this.media.insertPending(actor.tenantId, {
      id,
      ...owner.columns,
      kind: input.kind,
      contentType: input.contentType,
      objectKey: `tenants/${actor.tenantId}/${owner.path}/${id}`,
      uploadedBy: actor.userId,
    });
    const uploadUrl = await this.storage.createUploadUrl(
      media.objectKey,
      media.contentType,
    );
    return { media, uploadUrl };
  }

  /** Checks the file really arrived and matches what was announced. */
  async confirmUpload(actor: Actor, mediaId: string): Promise<MediaFile> {
    const media = await this.media.findById(actor.tenantId, mediaId);
    if (!media || media.status !== 'pending')
      throw new NotFoundError('media_file');

    const stored = await this.storage.stat(media.objectKey);
    if (!stored) throw new ValidationError('upload_missing');
    if (
      stored.contentType !== media.contentType ||
      stored.sizeBytes > MAX_UPLOAD_BYTES
    ) {
      await this.storage.delete(media.objectKey);
      await this.media.markDeleted(actor.tenantId, media.id);
      throw new ValidationError('upload_rejected');
    }

    await this.media.markUploaded(actor.tenantId, media.id, stored.sizeBytes);
    await this.audit.record({
      ...this.auditBase(actor, media.id),
      action: 'create',
    });
    return { ...media, status: 'uploaded', sizeBytes: stored.sizeBytes };
  }

  async listForService(
    actor: Actor,
    serviceId: string,
    kind?: MediaKind,
  ): Promise<MediaFile[]> {
    return this.media.listForService(actor.tenantId, serviceId, kind);
  }

  /** Uploaded files of a work, newest first. */
  async listForWork(actor: Actor, workId: string): Promise<MediaFile[]> {
    return this.media.listForWork(actor.tenantId, workId);
  }

  /** Any file of the laboratory, in whatever state; null if unknown. */
  async find(actor: Actor, mediaId: string): Promise<MediaFile | null> {
    return this.media.findById(actor.tenantId, mediaId);
  }

  /** Short-lived link for viewing; every call is written to the audit log. */
  async getViewUrl(actor: Actor, mediaId: string): Promise<string> {
    const media = await this.media.findById(actor.tenantId, mediaId);
    return this.viewUrlOf(actor, media);
  }

  /** Same as getViewUrl, for a file already loaded (e.g. from a list). */
  async viewUrlOf(actor: Actor, media: MediaFile | null): Promise<string> {
    if (
      !media ||
      media.status !== 'uploaded' ||
      media.tenantId !== actor.tenantId
    )
      throw new NotFoundError('media_file');
    await this.audit.record({
      ...this.auditBase(actor, media.id),
      action: 'read',
    });
    return this.storage.createDownloadUrl(media.objectKey);
  }

  /** Removes the file; the bucket's soft delete keeps it recoverable for 30 days. */
  async remove(actor: Actor, mediaId: string): Promise<void> {
    const media = await this.media.findById(actor.tenantId, mediaId);
    if (!media || media.status === 'deleted')
      throw new NotFoundError('media_file');
    await this.storage.delete(media.objectKey);
    await this.media.markDeleted(actor.tenantId, media.id);
    await this.audit.record({
      ...this.auditBase(actor, media.id),
      action: 'delete',
    });
  }

  private async owner(
    tenantId: string,
    input: UploadRequest,
  ): Promise<{
    columns: { serviceId: string } | { workId: string };
    path: string;
  }> {
    if ('workId' in input) {
      const work = await new WorksRepository(this.db).exists(
        tenantId,
        input.workId,
      );
      if (!work) throw new NotFoundError('work');
      return {
        columns: { workId: input.workId },
        path: `works/${input.workId}`,
      };
    }
    const service = await this.services.findById(tenantId, input.serviceId);
    if (!service) throw new NotFoundError('service');
    return {
      columns: { serviceId: service.id },
      path: `services/${service.id}`,
    };
  }

  private auditBase(actor: Actor, mediaId: string) {
    return {
      tenantId: actor.tenantId,
      actorId: actor.userId,
      entityType: 'media_file' as const,
      entityId: mediaId,
    };
  }
}
