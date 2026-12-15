import { PGlite } from '@electric-sql/pglite';
import { AuthService, createAuthRouter, errorHandler } from '@org/api-auth';
import { schema, tenants, type Db } from '@org/api-data';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { join } from 'node:path';
import request from 'supertest';
import { DoctorDirectory } from './doctor-directory';
import { createDoctorsRouter } from './http';

type Agent = ReturnType<typeof request.agent>;

// Fictional data only.
describe('doctors HTTP API', () => {
  let client: PGlite;
  let app: express.Express;
  let labA: string;
  let labB: string;
  let admin: Agent;
  let managerA: Agent;
  let managerB: Agent;
  let technicianA: Agent;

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

  beforeAll(async () => {
    client = new PGlite();
    const pglite = drizzle(client, { schema });
    await migrate(pglite, {
      migrationsFolder: join(__dirname, '../../../data/migrations'),
    });
    const db: Db = pglite;
    const auth = new AuthService(db);
    const options = { appUrl: 'https://crm.test', secureCookies: false };
    app = express();
    app.use(express.json());
    app.use('/api', createAuthRouter(auth, noMail, options));
    app.use(
      '/api',
      createDoctorsRouter(auth, new DoctorDirectory(db), options),
    );
    app.use(errorHandler);

    await auth.bootstrapSuperAdmin({
      username: 'admin',
      email: 'admin@example.com',
      password: 'parola-admin-1',
    });
    [{ id: labA }, { id: labB }] = await db
      .insert(tenants)
      .values([{ name: 'Laborator A' }, { name: 'Laborator B' }])
      .returning();
    admin = await login('admin', 'parola-admin-1');
    managerA = await onboard('manager.a', 'manager', labA);
    managerB = await onboard('manager.b', 'manager', labB);
    technicianA = await onboard('tehnician.a', 'technician', labA);
  });

  afterAll(() => client.close());

  it('requires a login', async () => {
    await request(app).get('/api/doctors').expect(401);
    await request(app).post('/api/doctors').send({ name: 'X' }).expect(401);
  });

  it('lets a manager add, edit and deactivate a doctor', async () => {
    const created = await managerA
      .post('/api/doctors')
      .send({
        name: '  Dr.  Test   Unu ',
        clinic: 'Clinica Test',
        city: 'Galați',
        phone: '0700 000 001',
        email: 'Dr.Test@Example.com',
      })
      .expect(201);
    expect(created.body.data).toMatchObject({
      name: 'Dr. Test Unu',
      clinic: 'Clinica Test',
      city: 'Galați',
      phone: '0700 000 001',
      email: 'dr.test@example.com',
      active: true,
      tenantId: labA,
    });
    const id: string = created.body.data.id;

    await managerA
      .put(`/api/doctors/${id}`)
      .send({ notes: 'Preferă livrare marțea' })
      .expect(200);
    await managerA
      .put(`/api/doctors/${id}`)
      .send({ active: false })
      .expect(200);

    const active = await managerA.get('/api/doctors').expect(200);
    expect(active.body.data.map((d: { id: string }) => d.id)).not.toContain(id);
    const all = await managerA.get('/api/doctors?all=1').expect(200);
    expect(all.body.data).toContainEqual(
      expect.objectContaining({
        id,
        active: false,
        notes: 'Preferă livrare marțea',
      }),
    );
  });

  it('rejects invalid contact details and duplicate names', async () => {
    const email = await managerA
      .post('/api/doctors')
      .send({ name: 'Dr. Test Email', email: 'nu-e-email' })
      .expect(400);
    expect(email.body.error.code).toBe('invalid_email');
    const phone = await managerA
      .post('/api/doctors')
      .send({ name: 'Dr. Test Tel', phone: 'abc' })
      .expect(400);
    expect(phone.body.error.code).toBe('invalid_phone');

    await managerA
      .post('/api/doctors')
      .send({ name: 'Dr. Test Doi' })
      .expect(201);
    const dup = await managerA
      .post('/api/doctors')
      .send({ name: 'DR. TEST  doi' })
      .expect(400);
    expect(dup.body.error.code).toBe('duplicate_doctor');
  });

  it('lets a technician read and add a doctor, not edit or import', async () => {
    await technicianA.get('/api/doctors').expect(200);
    const added = await technicianA
      .post('/api/doctors')
      .send({ name: 'Dr. Nou Tehnician' })
      .expect(201);
    await technicianA
      .put(`/api/doctors/${added.body.data.id}`)
      .send({ active: false })
      .expect(403);
    const dup = await technicianA
      .post('/api/doctors')
      .send({ name: 'dr. nou  tehnician' })
      .expect(400);
    expect(dup.body.error.code).toBe('duplicate_doctor');
    await technicianA
      .post('/api/doctors/import')
      .send({ names: ['Dr. X'] })
      .expect(403);
  });

  it('keeps laboratories apart', async () => {
    const own = await managerB
      .post('/api/doctors')
      .send({ name: 'Dr. Doar B' })
      .expect(201);
    const listA = await managerA.get('/api/doctors?all=1').expect(200);
    expect(listA.body.data.map((d: { name: string }) => d.name)).not.toContain(
      'Dr. Doar B',
    );
    await managerA
      .put(`/api/doctors/${own.body.data.id}`)
      .send({ name: 'Furat' })
      .expect(404);
    const viaParam = await managerA
      .get(`/api/doctors?tenantId=${labB}&all=1`)
      .expect(200);
    expect(
      viaParam.body.data.every(
        (d: { tenantId: string }) => d.tenantId === labA,
      ),
    ).toBe(true);
  });

  it('makes a super admin name the laboratory', async () => {
    const missing = await admin.get('/api/doctors').expect(400);
    expect(missing.body.error.code).toBe('tenant_required');
    const listB = await admin.get(`/api/doctors?tenantId=${labB}`).expect(200);
    expect(listB.body.data.map((d: { name: string }) => d.name)).toEqual([
      'Dr. Doar B',
    ]);
  });

  it('imports names, skipping known ones and reactivating inactive ones', async () => {
    const res = await managerB
      .post('/api/doctors/import')
      .send({
        names: ['dr. doar b', 'Dr. Nou Unu', 'Dr. Nou Doi', 'DR. NOU UNU'],
      })
      .expect(200);
    expect(res.body.data).toEqual({ created: 2, existing: 1 });

    const reactivate = await managerA
      .post('/api/doctors/import')
      .send({ names: ['Dr. Test Unu'] })
      .expect(200);
    expect(reactivate.body.data).toEqual({ created: 0, existing: 1 });
    const listA = await managerA.get('/api/doctors').expect(200);
    expect(listA.body.data.map((d: { name: string }) => d.name)).toContain(
      'Dr. Test Unu',
    );
  });

  it('rejects a malformed import as a whole', async () => {
    const res = await managerA
      .post('/api/doctors/import')
      .send({ names: ['Dr. Valid', 42] })
      .expect(400);
    expect(res.body.error.code).toBe('invalid_names');
    const list = await managerA.get('/api/doctors').expect(200);
    expect(list.body.data.map((d: { name: string }) => d.name)).not.toContain(
      'Dr. Valid',
    );
  });
});
