import { PGlite } from '@electric-sql/pglite';
import { AuthService, createAuthRouter, errorHandler } from '@org/api-auth';
import {
  auditLog,
  doctors,
  mediaFiles,
  schema,
  services,
  tenants,
  type Db,
  type MediaStorage,
  type StoredObject,
} from '@org/api-data';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { join } from 'node:path';
import request from 'supertest';
import { createWorkFilesRouter } from './files-http';
import { createWorksRouter } from './http';
import { WorkFiles } from './work-files';
import { WorkRegister } from './work-register';

type Agent = ReturnType<typeof request.agent>;

class FakeStorage implements MediaStorage {
  readonly objects = new Map<string, StoredObject>();
  failDeletes = false;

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
    if (this.failDeletes) throw new Error('storage down');
    this.objects.delete(objectKey);
  }
}

// Fictional data only.
describe('work files HTTP API', () => {
  let client: PGlite;
  let db: Db;
  let app: express.Express;
  let storage: FakeStorage;
  let labA: string;
  let labB: string;
  let admin: Agent;
  let managerA: Agent;
  let managerB: Agent;
  let technicianA: Agent;
  let technicianA2: Agent;
  let doctorA: string;
  let crownA: string;

  const noMail = { sendInvitation: async () => false };

  async function login(username: string, password: string) {
    const agent = request.agent(app);
    await agent
      .post('/api/auth/login')
      .send({ username, password })
      .expect(200);
    return agent;
  }

  async function onboard(username: string, role: string, tenantId: string) {
    const res = await admin
      .post('/api/invitations')
      .send({ email: `${username}@example.com`, role, tenantId })
      .expect(201);
    const token = new URL(res.body.data.acceptUrl).hash.replace('#token=', '');
    const agent = request.agent(app);
    await agent
      .post('/api/auth/accept-invitation')
      .send({ token, username, password: 'parola-sigura-1' })
      .expect(201);
    return agent;
  }

  async function newWork(): Promise<string> {
    const res = await managerA
      .post('/api/works')
      .send({
        doctorId: doctorA,
        patientName: 'Pacient Fictiv',
        receivedOn: '2026-12-01',
        items: [{ serviceId: crownA, quantity: 1 }],
        technicianIds: [],
      })
      .expect(201);
    return res.body.data.id;
  }

  /** Request a link, "PUT" the file into the fake bucket, confirm. */
  async function upload(
    agent: Agent,
    workId: string,
    contentType = 'image/jpeg',
    query = '',
  ): Promise<string> {
    const res = await agent
      .post(`/api/works/${workId}/files${query}`)
      .send({ contentType })
      .expect(201);
    const { fileId, uploadUrl } = res.body.data;
    const key = new URL(uploadUrl).pathname.slice(1);
    storage.objects.set(key, { sizeBytes: 2048, contentType });
    await agent
      .post(`/api/works/${workId}/files/${fileId}/confirm${query}`)
      .expect(200);
    return fileId;
  }

  function build(withStorage: boolean) {
    const auth = new AuthService(db);
    const options = { appUrl: 'https://crm.test', secureCookies: false };
    const store = withStorage ? storage : null;
    const built = express();
    built.use(express.json());
    built.use('/api', createAuthRouter(auth, noMail, options));
    built.use(
      '/api',
      createWorksRouter(
        auth,
        new WorkRegister(db, () => '2026-12-19', store),
        options,
      ),
    );
    built.use(
      '/api',
      createWorkFilesRouter(auth, new WorkFiles(db, store), options),
    );
    built.use(errorHandler);
    return built;
  }

  beforeAll(async () => {
    client = new PGlite();
    const pglite = drizzle(client, { schema });
    await migrate(pglite, {
      migrationsFolder: join(__dirname, '../../../data/migrations'),
    });
    db = pglite;
    storage = new FakeStorage();
    app = build(true);

    await new AuthService(db).bootstrapSuperAdmin({
      username: 'admin',
      email: 'admin@example.com',
      password: 'parola-admin-1',
    });
    [{ id: labA }, { id: labB }] = await db
      .insert(tenants)
      .values([{ name: 'Laborator A' }, { name: 'Laborator B' }])
      .returning();
    [{ id: doctorA }] = await db
      .insert(doctors)
      .values([{ tenantId: labA, name: 'Dr. Test A' }])
      .returning();
    [{ id: crownA }] = await db
      .insert(services)
      .values([{ tenantId: labA, name: 'Coroană test', priceBani: 30000 }])
      .returning();
    admin = await login('admin', 'parola-admin-1');
    managerA = await onboard('manager.a', 'manager', labA);
    managerB = await onboard('manager.b', 'manager', labB);
    technicianA = await onboard('tehnician.a', 'technician', labA);
    technicianA2 = await onboard('tehnician.a2', 'technician', labA);
  });

  afterAll(() => client.close());

  it('requires a login', async () => {
    const id = await newWork();
    await request(app).get(`/api/works/${id}/files`).expect(401);
    await request(app)
      .post(`/api/works/${id}/files`)
      .send({ contentType: 'image/jpeg' })
      .expect(401);
  });

  it('lets a technician add a photo that everyone in the lab sees', async () => {
    const id = await newWork();
    const fileId = await upload(technicianA, id);
    const object = [...storage.objects.keys()].find((k) => k.endsWith(fileId));
    expect(object).toBe(`tenants/${labA}/works/${id}/${fileId}`);

    const res = await managerA.get(`/api/works/${id}/files`).expect(200);
    expect(res.body.data).toEqual([
      expect.objectContaining({
        id: fileId,
        kind: 'photo',
        contentType: 'image/jpeg',
        sizeBytes: 2048,
        uploadedBy: 'tehnician.a',
        url: `https://download.test/${object}`,
        canDelete: true,
      }),
    ]);
    const asOther = await technicianA2
      .get(`/api/works/${id}/files`)
      .expect(200);
    expect(asOther.body.data[0]).toMatchObject({
      id: fileId,
      canDelete: false,
    });

    const audited = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, fileId));
    expect(audited.map((e) => e.action).sort()).toEqual([
      'create',
      'read',
      'read',
      'read',
    ]);
  });

  it('accepts PDFs as documents and refuses other types', async () => {
    const id = await newWork();
    await upload(managerA, id, 'application/pdf');
    const res = await managerA.get(`/api/works/${id}/files`).expect(200);
    expect(res.body.data[0]).toMatchObject({ kind: 'document' });
    const refused = await managerA
      .post(`/api/works/${id}/files`)
      .send({ contentType: 'text/html' })
      .expect(400);
    expect(refused.body.error.code).toBe('unsupported_content_type');
    await managerA.post(`/api/works/${id}/files`).send({}).expect(400);
  });

  it('rejects a confirm when the file never arrived or is not yours', async () => {
    const id = await newWork();
    const res = await technicianA
      .post(`/api/works/${id}/files`)
      .send({ contentType: 'image/png' })
      .expect(201);
    const { fileId } = res.body.data;
    await technicianA2
      .post(`/api/works/${id}/files/${fileId}/confirm`)
      .expect(404);
    const missing = await technicianA
      .post(`/api/works/${id}/files/${fileId}/confirm`)
      .expect(400);
    expect(missing.body.error.code).toBe('upload_missing');
    await technicianA
      .post(`/api/works/${id}/files/not-a-uuid/confirm`)
      .expect(404);
  });

  it('lets only the uploader or a manager delete a file', async () => {
    const id = await newWork();
    const mine = await upload(technicianA, id);
    const other = await upload(technicianA, id);
    await technicianA2.delete(`/api/works/${id}/files/${mine}`).expect(403);
    await technicianA.delete(`/api/works/${id}/files/${mine}`).expect(204);
    await managerA.delete(`/api/works/${id}/files/${other}`).expect(204);
    await managerA.delete(`/api/works/${id}/files/${other}`).expect(404);
    const res = await managerA.get(`/api/works/${id}/files`).expect(200);
    expect(res.body.data).toEqual([]);
  });

  it('keeps one lab out of another lab’s files', async () => {
    const id = await newWork();
    const fileId = await upload(managerA, id);
    await managerB.get(`/api/works/${id}/files`).expect(404);
    await managerB
      .post(`/api/works/${id}/files`)
      .send({ contentType: 'image/jpeg' })
      .expect(404);
    await managerB.delete(`/api/works/${id}/files/${fileId}`).expect(404);
    await managerB.post(`/api/works/${id}/files/${fileId}/confirm`).expect(404);
    // A file id under another work of the same lab is not found either.
    const otherWork = await newWork();
    await managerA
      .delete(`/api/works/${otherWork}/files/${fileId}`)
      .expect(404);
  });

  it('lets a super admin work on the lab they name', async () => {
    const id = await newWork();
    await admin.get(`/api/works/${id}/files`).expect(400);
    const fileId = await upload(admin, id, 'image/jpeg', `?tenantId=${labA}`);
    const res = await admin
      .get(`/api/works/${id}/files?tenantId=${labA}`)
      .expect(200);
    expect(res.body.data).toEqual([
      expect.objectContaining({ id: fileId, uploadedBy: 'admin' }),
    ]);
    await admin.get(`/api/works/${id}/files?tenantId=${labB}`).expect(404);
  });

  it('caps the number of files on a work', async () => {
    const id = await newWork();
    const rows = Array.from({ length: 40 }, (_, i) => ({
      tenantId: labA,
      workId: id,
      kind: 'photo' as const,
      status: 'uploaded' as const,
      objectKey: `tenants/${labA}/works/${id}/cap-${i}`,
      contentType: 'image/jpeg',
      uploadedBy: 'seed',
    }));
    await db.insert(mediaFiles).values(rows);
    const res = await managerA
      .post(`/api/works/${id}/files`)
      .send({ contentType: 'image/jpeg' })
      .expect(400);
    expect(res.body.error.code).toBe('work_files_full');
  });

  it('deletes the files together with their work', async () => {
    const id = await newWork();
    const fileId = await upload(technicianA, id);
    const key = `tenants/${labA}/works/${id}/${fileId}`;
    expect(storage.objects.has(key)).toBe(true);
    await managerA.delete(`/api/works/${id}`).expect(204);
    expect(storage.objects.has(key)).toBe(false);
    const [row] = await db
      .select()
      .from(mediaFiles)
      .where(eq(mediaFiles.id, fileId));
    expect(row).toMatchObject({ status: 'deleted', workId: null });
    const audited = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, fileId), eq(auditLog.action, 'delete')));
    expect(audited).toHaveLength(1);
  });

  it('still deletes the work when the bucket fails', async () => {
    const id = await newWork();
    await upload(managerA, id);
    storage.failDeletes = true;
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await managerA.delete(`/api/works/${id}`).expect(204);
      expect(spy).toHaveBeenCalledWith(
        '[ error ] work files left in storage:',
        1,
      );
    } finally {
      storage.failDeletes = false;
      spy.mockRestore();
    }
    await managerA.get(`/api/works/${id}`).expect(404);
  });

  it('answers files_unavailable when no bucket is configured', async () => {
    const id = await newWork();
    const bare = build(false);
    const agent = request.agent(bare);
    await agent
      .post('/api/auth/login')
      .send({ username: 'manager.a', password: 'parola-sigura-1' })
      .expect(200);
    const res = await agent.get(`/api/works/${id}/files`).expect(400);
    expect(res.body.error.code).toBe('files_unavailable');
    await agent.delete(`/api/works/${id}`).expect(204);
  });
});
