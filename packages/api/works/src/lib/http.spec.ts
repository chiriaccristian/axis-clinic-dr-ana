import { PGlite } from '@electric-sql/pglite';
import { AuthService, createAuthRouter, errorHandler } from '@org/api-auth';
import {
  auditLog,
  doctors,
  schema,
  services,
  tenants,
  type Db,
} from '@org/api-data';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { join } from 'node:path';
import request from 'supertest';
import { createWorksRouter } from './http';
import { WorkRegister } from './work-register';

type Agent = ReturnType<typeof request.agent>;

// Fictional data only.
describe('works HTTP API', () => {
  let client: PGlite;
  let db: Db;
  let app: express.Express;
  let labA: string;
  let labB: string;
  let admin: Agent;
  let managerA: Agent;
  let managerB: Agent;
  let technicianA: Agent;
  let doctorA: string;
  let inactiveDoctorA: string;
  let doctorB: string;
  let crownA: string;
  let modelA: string;
  let unpricedA: string;
  let technicianId: string;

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

  function work(overrides: Record<string, unknown> = {}) {
    return {
      doctorId: doctorA,
      patientName: 'Pacient Fictiv',
      receivedOn: '2026-11-20',
      shade: 'a3.5',
      items: [
        { serviceId: crownA, quantity: 3 },
        { serviceId: modelA, quantity: 1, unitPriceBani: 0 },
      ],
      technicianIds: [technicianId],
      ...overrides,
    };
  }

  beforeAll(async () => {
    client = new PGlite();
    const pglite = drizzle(client, { schema });
    await migrate(pglite, {
      migrationsFolder: join(__dirname, '../../../data/migrations'),
    });
    db = pglite;
    const auth = new AuthService(db);
    const options = { appUrl: 'https://crm.test', secureCookies: false };
    app = express();
    app.use(express.json());
    app.use('/api', createAuthRouter(auth, noMail, options));
    app.use(
      '/api',
      createWorksRouter(
        auth,
        new WorkRegister(db, () => '2026-12-11'),
        options,
      ),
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
    [{ id: doctorA }, { id: inactiveDoctorA }, { id: doctorB }] = await db
      .insert(doctors)
      .values([
        { tenantId: labA, name: 'Dr. Test A' },
        { tenantId: labA, name: 'Dr. Test Inactiv', active: false },
        { tenantId: labB, name: 'Dr. Test B' },
      ])
      .returning();
    [{ id: crownA }, { id: modelA }, { id: unpricedA }] = await db
      .insert(services)
      .values([
        { tenantId: labA, name: 'Coroană test', priceBani: 30000 },
        { tenantId: labA, name: 'Model test', priceBani: 5000 },
        { tenantId: labA, name: 'Fără preț' },
      ])
      .returning();
    admin = await login('admin', 'parola-admin-1');
    managerA = await onboard('manager.a', 'manager', labA);
    managerB = await onboard('manager.b', 'manager', labB);
    technicianA = await onboard('tehnician.a', 'technician', labA);
    const team = await managerA.get('/api/works/team').expect(200);
    technicianId = team.body.data.find(
      (m: { username: string }) => m.username === 'tehnician.a',
    ).id;
  });

  afterAll(() => client.close());

  it('requires a login', async () => {
    await request(app).get('/api/works?month=2026-11').expect(401);
    await request(app).post('/api/works').send(work()).expect(401);
  });

  it('records a work with catalog prices, overrides and a total', async () => {
    const res = await managerA
      .post('/api/works')
      .send(work({ adjustmentBani: -1000, adjustmentReason: 'Reducere' }))
      .expect(201);
    expect(res.body.data).toMatchObject({
      tenantId: labA,
      doctorName: 'Dr. Test A',
      patientName: 'Pacient Fictiv',
      shade: 'A3.5',
      status: 'received',
      paymentStatus: 'unpaid',
      items: [
        { serviceName: 'Coroană test', quantity: 3, unitPriceBani: 30000 },
        { serviceName: 'Model test', quantity: 1, unitPriceBani: 0 },
      ],
      technicians: [{ userId: technicianId, username: 'tehnician.a' }],
      totalBani: 89000,
    });
    const audited = await db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.entityId, res.body.data.id),
          eq(auditLog.action, 'create'),
        ),
      );
    expect(audited).toHaveLength(1);
  });

  it('lists a month with its totals', async () => {
    const paid = await managerA
      .post('/api/works')
      .send(
        work({
          receivedOn: '2026-11-02',
          paymentStatus: 'paid',
          items: [{ serviceId: crownA, quantity: 1 }],
        }),
      )
      .expect(201);
    await managerA
      .post('/api/works')
      .send(work({ receivedOn: '2026-10-31' }))
      .expect(201);

    const res = await managerA.get('/api/works?month=2026-11').expect(200);
    const ids = res.body.data.map((w: { id: string }) => w.id);
    expect(ids).toContain(paid.body.data.id);
    expect(
      res.body.data.every((w: { receivedOn: string }) =>
        w.receivedOn.startsWith('2026-11'),
      ),
    ).toBe(true);
    expect(res.body.summary).toMatchObject({
      count: res.body.data.length,
      paidBani: 30000,
    });
    expect(res.body.summary.totalBani).toBe(
      res.body.summary.paidBani + res.body.summary.unpaidBani,
    );

    const bad = await managerA.get('/api/works?month=2026-13').expect(400);
    expect(bad.body.error.code).toBe('invalid_month');
  });

  it('keeps the saved price when the catalog changes', async () => {
    const created = await managerA.post('/api/works').send(work()).expect(201);
    await db
      .update(services)
      .set({ priceBani: 99999, name: 'Coroană nouă' })
      .where(eq(services.id, crownA));
    const edited = await managerA
      .put(`/api/works/${created.body.data.id}`)
      .send(
        work({
          items: [
            {
              serviceId: crownA,
              quantity: 3,
              unitPriceBani: created.body.data.items[0].unitPriceBani,
            },
          ],
          notes: 'Atenție la ocluzie',
        }),
      )
      .expect(200);
    expect(edited.body.data.items[0]).toMatchObject({
      serviceName: 'Coroană test',
      unitPriceBani: 30000,
    });
    expect(edited.body.data.totalBani).toBe(90000);
    await db
      .update(services)
      .set({ priceBani: 30000, name: 'Coroană test' })
      .where(eq(services.id, crownA));
  });

  it('rejects invalid works', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ doctorId: doctorB }, 'invalid_doctor'],
      [{ doctorId: inactiveDoctorA }, 'invalid_doctor'],
      [{ receivedOn: '2026-02-30' }, 'invalid_received_on'],
      [{ dueOn: '2026-11-01' }, 'invalid_due_on'],
      [{ shade: 'Z9' }, 'invalid_shade'],
      [{ items: [] }, 'invalid_work_items'],
      [{ items: [{ serviceId: crownA, quantity: 0 }] }, 'invalid_quantity'],
      [{ items: [{ serviceId: unpricedA, quantity: 1 }] }, 'price_required'],
      [{ technicianIds: [technicianId, technicianId] }, 'invalid_technicians'],
      [
        { items: [{ serviceId: crownA, quantity: 1 }], adjustmentBani: -40000 },
        'invalid_total',
      ],
    ];
    for (const [overrides, code] of cases) {
      const res = await managerA
        .post('/api/works')
        .send(work(overrides))
        .expect(400);
      expect(res.body.error.code).toBe(code);
    }
  });

  it('lets a technician read and move a work along, not edit or delete it', async () => {
    const created = await managerA.post('/api/works').send(work()).expect(201);
    const id: string = created.body.data.id;

    await technicianA.get('/api/works?month=2026-11').expect(200);
    await technicianA.get(`/api/works/${id}`).expect(200);
    await technicianA.put(`/api/works/${id}`).send(work()).expect(403);
    await technicianA.delete(`/api/works/${id}`).expect(403);

    const delivered = await technicianA
      .put(`/api/works/${id}/status`)
      .send({ status: 'delivered' })
      .expect(200);
    expect(delivered.body.data).toMatchObject({
      status: 'delivered',
      deliveredOn: '2026-12-11',
    });
    const back = await technicianA
      .put(`/api/works/${id}/status`)
      .send({ status: 'ready' })
      .expect(200);
    expect(back.body.data.deliveredOn).toBeNull();
    await technicianA
      .put(`/api/works/${id}/status`)
      .send({ status: 'lost' })
      .expect(400);
  });

  it('lets a technician record a work at catalog prices only', async () => {
    const res = await technicianA
      .post('/api/works')
      .send(
        work({
          items: [{ serviceId: crownA, quantity: 2, unitPriceBani: 1 }],
          adjustmentBani: -5000,
          adjustmentReason: 'Reducere',
          paymentStatus: 'paid',
        }),
      )
      .expect(201);
    expect(res.body.data).toMatchObject({
      items: [{ serviceName: 'Coroană test', unitPriceBani: 30000 }],
      adjustmentBani: 0,
      adjustmentReason: null,
      paymentStatus: 'unpaid',
      totalBani: 60000,
      technicians: [{ userId: technicianId }],
    });
    const unpriced = await technicianA
      .post('/api/works')
      .send(work({ items: [{ serviceId: unpricedA, quantity: 1 }] }))
      .expect(400);
    expect(unpriced.body.error.code).toBe('price_required');
  });

  it('lets lab people put themselves on a work others are on, up to three', async () => {
    const second = await onboard('tehnician.b', 'technician', labA);
    const third = await onboard('tehnician.c', 'technician', labA);
    const created = await managerA.post('/api/works').send(work()).expect(201);
    const id: string = created.body.data.id;
    const names = (body: {
      data: { technicians: Array<{ username: string }> };
    }) => body.data.technicians.map((t) => t.username);

    const joined = await second
      .post(`/api/works/${id}/technicians/me`)
      .expect(200);
    expect(names(joined.body)).toEqual(['tehnician.a', 'tehnician.b']);
    // Joining twice changes nothing.
    await second.post(`/api/works/${id}/technicians/me`).expect(200);
    await managerA.post(`/api/works/${id}/technicians/me`).expect(200);

    const full = await third
      .post(`/api/works/${id}/technicians/me`)
      .expect(400);
    expect(full.body.error.code).toBe('work_team_full');

    const left = await second
      .delete(`/api/works/${id}/technicians/me`)
      .expect(200);
    expect(names(left.body)).toEqual(['tehnician.a', 'manager.a']);
    const rejoined = await third
      .post(`/api/works/${id}/technicians/me`)
      .expect(200);
    expect(names(rejoined.body)).toEqual([
      'tehnician.a',
      'manager.a',
      'tehnician.c',
    ]);

    await managerB.post(`/api/works/${id}/technicians/me`).expect(404);
    await admin
      .post(`/api/works/${id}/technicians/me?tenantId=${labA}`)
      .expect(403);
    await request(app).post(`/api/works/${id}/technicians/me`).expect(401);
  });

  it('keeps laboratories apart', async () => {
    const created = await managerA.post('/api/works').send(work()).expect(201);
    const id: string = created.body.data.id;
    await managerB.get(`/api/works/${id}`).expect(404);
    await managerB.put(`/api/works/${id}`).send(work()).expect(404);
    await managerB
      .put(`/api/works/${id}/status`)
      .send({ status: 'ready' })
      .expect(404);
    await managerB.delete(`/api/works/${id}`).expect(404);
    const listB = await managerB.get('/api/works?month=2026-11').expect(200);
    expect(listB.body.data).toEqual([]);
    // Lab B cannot use lab A's services or people either.
    const foreign = await managerB
      .post('/api/works')
      .send(work({ doctorId: doctorB }))
      .expect(400);
    expect(foreign.body.error.code).toBe('invalid_work_items');
    const team = await managerB.get('/api/works/team').expect(200);
    expect(team.body.data.map((m: { username: string }) => m.username)).toEqual(
      ['manager.b'],
    );
  });

  it('makes a super admin name the laboratory', async () => {
    const missing = await admin.get('/api/works?month=2026-11').expect(400);
    expect(missing.body.error.code).toBe('tenant_required');
    await admin.get(`/api/works?month=2026-11&tenantId=${labA}`).expect(200);
  });

  it('lets a manager delete a work', async () => {
    const created = await managerA.post('/api/works').send(work()).expect(201);
    const id: string = created.body.data.id;
    await managerA.delete(`/api/works/${id}`).expect(204);
    await managerA.get(`/api/works/${id}`).expect(404);
  });
});
