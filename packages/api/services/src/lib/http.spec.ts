import { PGlite } from '@electric-sql/pglite';
import { AuthService, errorHandler } from '@org/api-auth';
import { schema, tenants, type Db } from '@org/api-data';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { join } from 'node:path';
import request from 'supertest';
import { createAuthRouter } from '@org/api-auth';
import { createServicesRouter } from './http';
import { ServiceCatalog } from './service-catalog';

type Agent = ReturnType<typeof request.agent>;

describe('services HTTP API', () => {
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
      createServicesRouter(auth, new ServiceCatalog(db), options),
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
    await request(app).get('/api/services').expect(401);
    await request(app).post('/api/services').send({ name: 'X' }).expect(401);
  });

  it('lets a manager create, edit and deactivate a service', async () => {
    const created = await managerA
      .post('/api/services')
      .send({
        name: '  Coroană   zirconiu ',
        priceBani: 25000,
        category: 'Fixe',
      })
      .expect(201);
    expect(created.body.data).toMatchObject({
      name: 'Coroană zirconiu',
      priceBani: 25000,
      category: 'Fixe',
      active: true,
      tenantId: labA,
    });
    const id: string = created.body.data.id;

    await managerA
      .put(`/api/services/${id}`)
      .send({ priceBani: 27000 })
      .expect(200);
    await managerA
      .put(`/api/services/${id}`)
      .send({ active: false })
      .expect(200);

    const active = await managerA.get('/api/services').expect(200);
    expect(active.body.data.map((s: { id: string }) => s.id)).not.toContain(id);
    const all = await managerA.get('/api/services?all=1').expect(200);
    expect(all.body.data).toContainEqual(
      expect.objectContaining({ id, priceBani: 27000, active: false }),
    );
  });

  it('rejects invalid input and duplicate names', async () => {
    await managerA.post('/api/services').send({ name: ' ' }).expect(400);
    const badPrice = await managerA
      .post('/api/services')
      .send({ name: 'Gutieră', priceBani: 12.5 })
      .expect(400);
    expect(badPrice.body.error.code).toBe('invalid_price');

    await managerA
      .post('/api/services')
      .send({ name: 'Model printat', priceBani: 2500 })
      .expect(201);
    const dup = await managerA
      .post('/api/services')
      .send({ name: 'MODEL  printat' })
      .expect(400);
    expect(dup.body.error.code).toBe('duplicate_name');
  });

  it('lets a technician read but not add, reprice or remove', async () => {
    const listed = await technicianA.get('/api/services').expect(200);
    const [first] = listed.body.data as Array<{ id: string }>;
    if (first) {
      await technicianA
        .put(`/api/services/${first.id}`)
        .send({ priceBani: 1 })
        .expect(403);
      await technicianA
        .put(`/api/services/${first.id}`)
        .send({ active: false })
        .expect(403);
    }
    await technicianA
      .post('/api/services')
      .send({ name: 'Ceva', priceBani: 100 })
      .expect(403);
    await technicianA
      .post('/api/services/import')
      .send({ items: [{ name: 'Ceva', priceBani: 100 }] })
      .expect(403);
  });

  it('keeps laboratories apart', async () => {
    const own = await managerB
      .post('/api/services')
      .send({ name: 'Doar în B', priceBani: 1000 })
      .expect(201);
    const listA = await managerA.get('/api/services?all=1').expect(200);
    expect(listA.body.data.map((s: { name: string }) => s.name)).not.toContain(
      'Doar în B',
    );

    // Editing another laboratory's service looks like it does not exist,
    // and a manager cannot reach another laboratory through `tenantId`.
    await managerA
      .put(`/api/services/${own.body.data.id}`)
      .send({ priceBani: 1 })
      .expect(404);
    const viaParam = await managerA
      .get(`/api/services?tenantId=${labB}&all=1`)
      .expect(200);
    expect(
      viaParam.body.data.every(
        (s: { tenantId: string }) => s.tenantId === labA,
      ),
    ).toBe(true);
  });

  it('makes a super admin name the laboratory', async () => {
    const missing = await admin.get('/api/services').expect(400);
    expect(missing.body.error.code).toBe('tenant_required');
    await admin
      .get('/api/services?tenantId=00000000-0000-4000-8000-000000000000')
      .expect(404);
    const listB = await admin.get(`/api/services?tenantId=${labB}`).expect(200);
    expect(listB.body.data.map((s: { name: string }) => s.name)).toEqual([
      'Doar în B',
    ]);
  });

  it('imports a price list, matching names and keeping the last price', async () => {
    const res = await managerA
      .post('/api/services/import')
      .send({
        items: [
          { name: 'Cmc', priceBani: 18000 },
          { name: 'CMC', priceBani: 21000 },
          { name: 'model printat', priceBani: 2500 },
          { name: 'Coroană zirconiu', priceBani: 27000 },
        ],
      })
      .expect(200);
    // Model printat exists at the same price; the zirconia crown was
    // inactive, so it is updated (made active again).
    expect(res.body.data).toEqual({ created: 1, updated: 1, unchanged: 1 });

    const list = await managerA.get('/api/services').expect(200);
    const cmc = list.body.data.filter(
      (s: { name: string }) => s.name.toLowerCase() === 'cmc',
    );
    expect(cmc).toEqual([expect.objectContaining({ priceBani: 21000 })]);
    expect(list.body.data).toContainEqual(
      expect.objectContaining({ name: 'Coroană zirconiu', active: true }),
    );
  });

  it('rejects a malformed import as a whole', async () => {
    const res = await managerA
      .post('/api/services/import')
      .send({
        items: [{ name: 'Nou valid', priceBani: 100 }, { name: 'Fără preț' }],
      })
      .expect(400);
    expect(res.body.error.code).toBe('invalid_items');
    const list = await managerA.get('/api/services').expect(200);
    expect(list.body.data.map((s: { name: string }) => s.name)).not.toContain(
      'Nou valid',
    );
    await managerA.post('/api/services/import').send({ items: [] }).expect(400);
  });
});
