import {
  ForbiddenError,
  isUuid,
  resolveTenantId,
  type SessionUser,
} from '@org/api-auth';
import {
  MediaRepository,
  MediaService,
  NotFoundError,
  ValidationError,
  WorksRepository,
  type Db,
  type MediaFile,
  type MediaStorage,
} from '@org/api-data';
import {
  WORK_MAX_FILES,
  workFileKind,
  type WorkFile,
  type WorkFileUpload,
} from '@org/models';

/**
 * Photos and PDFs of a work (impressions, models, the doctor's order).
 * Everyone of the laboratory sees and adds them; only the uploader or a
 * manager (or a super admin) deletes one. Files go straight from the browser
 * to the private bucket through short-lived signed links; every upload,
 * view and delete is audited by MediaService.
 */
export class WorkFiles {
  private readonly media: MediaService | null;

  constructor(
    private readonly db: Db,
    storage: MediaStorage | null,
  ) {
    this.media = storage ? new MediaService(db, storage) : null;
  }

  async list(
    actor: SessionUser,
    tenantParam: unknown,
    workId: string,
  ): Promise<WorkFile[]> {
    const { media, tenantId } = await this.scope(actor, tenantParam, workId);
    const scoped = { tenantId, userId: actor.id };
    const files = await media.listForWork(scoped, workId);
    const names = await new MediaRepository(this.db).uploaderNames(
      files.map((f) => f.uploadedBy),
    );
    return Promise.all(
      files.map(async (file) =>
        toJson(
          file,
          await media.viewUrlOf(scoped, file),
          names.get(file.uploadedBy) ?? null,
          canDelete(actor, file),
        ),
      ),
    );
  }

  async requestUpload(
    actor: SessionUser,
    tenantParam: unknown,
    workId: string,
    body: unknown,
  ): Promise<WorkFileUpload> {
    const { media, tenantId } = await this.scope(actor, tenantParam, workId);
    const contentType =
      typeof body === 'object' && body !== null
        ? (body as Record<string, unknown>)['contentType']
        : undefined;
    const kind = workFileKind(contentType);
    if (!kind || typeof contentType !== 'string')
      throw new ValidationError('unsupported_content_type');
    const count = await new MediaRepository(this.db).countForWork(
      tenantId,
      workId,
    );
    if (count >= WORK_MAX_FILES) throw new ValidationError('work_files_full');
    const { media: file, uploadUrl } = await media.requestUpload(
      { tenantId, userId: actor.id },
      { workId, kind, contentType },
    );
    return { fileId: file.id, uploadUrl };
  }

  /** After the browser has PUT the file: checks it arrived and lists it. */
  async confirm(
    actor: SessionUser,
    tenantParam: unknown,
    workId: string,
    fileId: string,
  ): Promise<WorkFile> {
    const { media, tenantId } = await this.scope(actor, tenantParam, workId);
    const scoped = { tenantId, userId: actor.id };
    const file = await this.fileOf(media, scoped, workId, fileId);
    if (file.uploadedBy !== actor.id) throw new NotFoundError('media_file');
    const uploaded = await media.confirmUpload(scoped, file.id);
    const names = await new MediaRepository(this.db).uploaderNames([actor.id]);
    return toJson(
      uploaded,
      await media.viewUrlOf(scoped, uploaded),
      names.get(actor.id) ?? null,
      true,
    );
  }

  async remove(
    actor: SessionUser,
    tenantParam: unknown,
    workId: string,
    fileId: string,
  ): Promise<void> {
    const { media, tenantId } = await this.scope(actor, tenantParam, workId);
    const scoped = { tenantId, userId: actor.id };
    const file = await this.fileOf(media, scoped, workId, fileId);
    if (!canDelete(actor, file)) throw new ForbiddenError();
    await media.remove(scoped, file.id);
  }

  private async scope(
    actor: SessionUser,
    tenantParam: unknown,
    workId: string,
  ): Promise<{ media: MediaService; tenantId: string }> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam);
    if (!this.media) throw new ValidationError('files_unavailable');
    if (
      !isUuid(workId) ||
      !(await new WorksRepository(this.db).exists(tenantId, workId))
    )
      throw new NotFoundError('work');
    return { media: this.media, tenantId };
  }

  private async fileOf(
    media: MediaService,
    scoped: { tenantId: string; userId: string },
    workId: string,
    fileId: string,
  ): Promise<MediaFile> {
    const file = isUuid(fileId) ? await media.find(scoped, fileId) : null;
    if (!file || file.workId !== workId || file.status === 'deleted')
      throw new NotFoundError('media_file');
    return file;
  }
}

function canDelete(actor: SessionUser, file: MediaFile): boolean {
  return actor.role !== 'technician' || file.uploadedBy === actor.id;
}

function toJson(
  file: MediaFile,
  url: string,
  uploadedBy: string | null,
  deletable: boolean,
): WorkFile {
  return {
    id: file.id,
    kind: file.contentType === 'application/pdf' ? 'document' : 'photo',
    contentType: file.contentType,
    sizeBytes: file.sizeBytes,
    uploadedBy,
    createdAt: file.createdAt.toISOString(),
    url,
    canDelete: deletable,
  };
}
