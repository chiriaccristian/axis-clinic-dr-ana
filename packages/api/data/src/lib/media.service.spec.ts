import { eq } from 'drizzle-orm';
import type { Db } from './db';
import { NotFoundError, ValidationError } from './errors';
import type { MediaStorage, StoredObject } from './media-storage';
import { MediaService, type Actor } from './media.service';
import { ServicesRepository } from './services.repository';
import { MediaRepository } from './media.repository';
import { auditLog, doctors, users, works } from './schema';
import { createTenant, createTestDb } from './test-db';

class FakeStorage implements MediaStorage {
  readonly objects = new Map<string, StoredObject>();

  async createUploadUrl(objectKey: string): Promise<string> {
    return `https://upload.test/${objectKey}`;
  }
  async createDownloadUrl(objectKey: string): Promise<string> {
    return `https://download.test/${objectKey}`;
  }
  async stat(objectKey: string): Promise<StoredObject | null> {
    return this.objects.get(objectKey) ?? null;
  }
  async delete(objectKey: string): Promise<void> {
    this.objects.delete(objectKey);
  }
}

describe('MediaService', () => {
  let db: Db;
  let close: () => Promise<void>;
  let storage: FakeStorage;
  let service: MediaService;
  let actor: Actor;
  let otherActor: Actor;
  let serviceId: string;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    storage = new FakeStorage();
    service = new MediaService(db, storage);
    actor = { tenantId: await createTenant(db, 'A'), userId: 'technician-a' };
    otherActor = {
      tenantId: await createTenant(db, 'B'),
      userId: 'technician-b',
    };
    serviceId = (
      await new ServicesRepository(db).create(actor.tenantId, {
        name: 'Coroană zirconiu',
      })
    ).id;
  });

  afterAll(() => close());

  async function uploadPhoto() {
    const { media, uploadUrl } = await service.requestUpload(actor, {
      serviceId,
      kind: 'photo',
      contentType: 'image/jpeg',
    });
    storage.objects.set(media.objectKey, {
      sizeBytes: 1234,
      contentType: 'image/jpeg',
    });
    return { media: await service.confirmUpload(actor, media.id), uploadUrl };
  }

  it('uploads with an ID-only object key and lists the file', async () => {
    const { media, uploadUrl } = await uploadPhoto();
    expect(media.objectKey).toBe(
      `tenants/${actor.tenantId}/services/${serviceId}/${media.id}`,
    );
    expect(uploadUrl).toContain(media.objectKey);
    expect(media).toMatchObject({ status: 'uploaded', sizeBytes: 1234 });
    expect(
      (await service.listForService(actor, serviceId, 'photo')).map(
        (m) => m.id,
      ),
    ).toContain(media.id);
  });

  it('audits every view', async () => {
    const { media } = await uploadPhoto();
    await service.getViewUrl(actor, media.id);
    const entries = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, media.id));
    expect(entries.map((e) => e.action).sort()).toEqual(['create', 'read']);
    expect(entries.every((e) => e.actorId === 'technician-a')).toBe(true);
  });

  it('rejects unsupported file types', async () => {
    await expect(
      service.requestUpload(actor, {
        serviceId,
        kind: 'other',
        contentType: 'text/html',
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects a file whose type differs from what was announced', async () => {
    const { media } = await service.requestUpload(actor, {
      serviceId,
      kind: 'photo',
      contentType: 'image/png',
    });
    storage.objects.set(media.objectKey, {
      sizeBytes: 10,
      contentType: 'text/html',
    });
    await expect(service.confirmUpload(actor, media.id)).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(storage.objects.has(media.objectKey)).toBe(false);
  });

  it('keeps files of one laboratory invisible to another', async () => {
    const { media } = await uploadPhoto();
    await expect(
      service.requestUpload(otherActor, {
        serviceId,
        kind: 'photo',
        contentType: 'image/jpeg',
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      service.getViewUrl(otherActor, media.id),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.remove(otherActor, media.id)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(await service.listForService(otherActor, serviceId)).toEqual([]);
  });

  it('removes the file and hides it from lists', async () => {
    const { media } = await uploadPhoto();
    await service.remove(actor, media.id);
    expect(storage.objects.has(media.objectKey)).toBe(false);
    expect(
      (await service.listForService(actor, serviceId)).map((m) => m.id),
    ).not.toContain(media.id);
    await expect(service.getViewUrl(actor, media.id)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe('MediaService for works', () => {
  let db: Db;
  let close: () => Promise<void>;
  let storage: FakeStorage;
  let service: MediaService;
  let actor: Actor;
  let otherActor: Actor;
  let workId: string;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    storage = new FakeStorage();
    service = new MediaService(db, storage);
    const tenantId = await createTenant(db, 'A');
    const [user] = await db
      .insert(users)
      .values({
        tenantId,
        role: 'technician',
        email: 'tehnician@example.com',
        username: 'tehnician.test',
        passwordHash: 'x',
        status: 'active',
      })
      .returning();
    actor = { tenantId, userId: user.id };
    otherActor = { tenantId: await createTenant(db, 'B'), userId: 'other' };
    const [doctor] = await db
      .insert(doctors)
      .values({ tenantId, name: 'Dr. Fictiv' })
      .returning();
    const [work] = await db
      .insert(works)
      .values({
        tenantId,
        doctorId: doctor.id,
        patientName: 'Pacient Fictiv',
        receivedOn: '2026-12-01',
        totalBani: 0,
      })
      .returning();
    workId = work.id;
  });

  afterAll(() => close());

  async function uploadToWork() {
    const { media } = await service.requestUpload(actor, {
      workId,
      kind: 'photo',
      contentType: 'image/jpeg',
    });
    storage.objects.set(media.objectKey, {
      sizeBytes: 10,
      contentType: 'image/jpeg',
    });
    return service.confirmUpload(actor, media.id);
  }

  it('stores work files under the work and lists them', async () => {
    const media = await uploadToWork();
    expect(media.objectKey).toBe(
      `tenants/${actor.tenantId}/works/${workId}/${media.id}`,
    );
    expect(media.serviceId).toBeNull();
    expect(
      (await service.listForWork(actor, workId)).map((m) => m.id),
    ).toContain(media.id);
    const repo = new MediaRepository(db);
    expect(await repo.countForWork(actor.tenantId, workId)).toBeGreaterThan(0);
    expect(
      (await repo.uploaderNames([actor.userId, 'not-a-uuid'])).get(
        actor.userId,
      ),
    ).toBe('tehnician.test');
    expect((await repo.uploaderNames(['seed'])).size).toBe(0);
  });

  it('refuses a work of another laboratory', async () => {
    await expect(
      service.requestUpload(otherActor, {
        workId,
        kind: 'photo',
        contentType: 'image/jpeg',
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
    const media = await uploadToWork();
    expect(await service.find(otherActor, media.id)).toBeNull();
    await expect(service.viewUrlOf(otherActor, media)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('marks every file of a work deleted at once', async () => {
    const media = await uploadToWork();
    const removed = await new MediaRepository(db).markDeletedForWork(
      actor.tenantId,
      workId,
    );
    expect(removed.map((r) => r.id)).toContain(media.id);
    expect(await service.listForWork(actor, workId)).toEqual([]);
  });
});
