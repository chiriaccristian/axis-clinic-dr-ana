import {
  AuthService,
  createAuthRouter,
  createRequireUser,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { createCabinetApp } from '@org/cabinet-api-core';
import {
  AuditRepository,
  tenants,
  users,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import { dateKey } from '@org/cabinet-models';
import request from 'supertest';
import { createMoneyRouter } from './http';
import { MoneyService } from './money.service';

type Agent = ReturnType<typeof request.agent>;

const google: GoogleVerifier = {
  verify: async (credential) => ({
    email: credential,
    emailVerified: true,
    name: null,
  }),
};

const MISSING = '0b8f4c1e-2f6a-4c4b-9a59-3c1d2e4f5a6b';

describe('money routes', () => {
  let db: Db;
  let close: () => Promise<void>;
  let app: ReturnType<typeof createCabinetApp>;
  let doctor: Agent;
  let otherDoctor: Agent;
  let tenantId: string;
  let service: MoneyService;
  const thisMonth = dateKey(new Date()).slice(0, 7);

  async function login(email: string): Promise<Agent> {
    const agent = request.agent(app);
    await agent
      .post('/api/auth/google')
      .send({ credential: email })
      .expect(200);
    return agent;
  }

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    const auth = new AuthService(db, google);
    await auth.ensureSetup({
      practiceName: 'Cabinet Test',
      users: [{ email: 'doctor@example.com', role: 'owner' }],
    });
    const [other] = await db
      .insert(tenants)
      .values({ name: 'Alt cabinet' })
      .returning();
    await db
      .insert(users)
      .values({ tenantId: other.id, email: 'alt@example.com', role: 'owner' });
    const options = { secureCookies: false, googleClientId: 'id' };
    service = new MoneyService(db);
    app = createCabinetApp({
      logError: () => undefined,
      mount: (api) => {
        api.use(createAuthRouter(auth, options));
        api.use(createMoneyRouter(service, createRequireUser(auth, options)));
      },
    });
    doctor = await login('doctor@example.com');
    otherDoctor = await login('alt@example.com');
    tenantId = (await doctor.get('/api/auth/me')).body.data.tenantId;
  });

  afterAll(() => close());

  it('needs a session', async () => {
    expect((await request(app).get('/api/money?month=2026-12')).status).toBe(
      401,
    );
    expect((await request(app).get('/api/money/categories')).status).toBe(401);
  });

  it('starts a practice with consumables and transport', async () => {
    const list = await doctor.get('/api/money/categories').expect(200);
    expect(list.body.data).toEqual([
      { id: expect.any(String), name: 'Consumabile', active: true },
      { id: expect.any(String), name: 'Transport', active: true },
    ]);
    // Asking again does not add them twice.
    expect((await doctor.get('/api/money/categories')).body.data).toHaveLength(
      2,
    );
  });

  it('adds, renames and retires kinds of expenses', async () => {
    const created = await doctor
      .post('/api/money/categories')
      .send({ name: 'Cursuri' })
      .expect(201);
    expect(created.body.data).toMatchObject({ name: 'Cursuri', active: true });
    const duplicate = await doctor
      .post('/api/money/categories')
      .send({ name: 'cursuri' })
      .expect(409);
    expect(duplicate.body.error.code).toBe('category_exists');
    await doctor.post('/api/money/categories').send({ name: '' }).expect(400);

    const id = created.body.data.id;
    const renamed = await doctor
      .put(`/api/money/categories/${id}`)
      .send({ name: 'Cursuri și congrese', active: false })
      .expect(200);
    expect(renamed.body.data).toEqual({
      id,
      name: 'Cursuri și congrese',
      active: false,
    });
    const clash = await doctor
      .put(`/api/money/categories/${id}`)
      .send({ name: 'Transport' })
      .expect(409);
    expect(clash.body.error.code).toBe('category_exists');
    await doctor
      .put(`/api/money/categories/${MISSING}`)
      .send({ name: 'X' })
      .expect(404);
    await doctor
      .put('/api/money/categories/not-an-id')
      .send({ name: 'X' })
      .expect(404);

    // Inactive kinds come last.
    const names = (await doctor.get('/api/money/categories')).body.data.map(
      (c: { name: string }) => c.name,
    );
    expect(names).toEqual(['Consumabile', 'Transport', 'Cursuri și congrese']);
  });

  it('records income and expenses with the server time, and audits them', async () => {
    const [consumables, , retired] = (await doctor.get('/api/money/categories'))
      .body.data;
    const before = Date.now();
    const income = await doctor
      .post('/api/money/income')
      .send({ line: 'surgery', amountBani: 150_000, occurredAt: '2020-01-01' })
      .expect(201);
    expect(income.body.data).toEqual({
      id: expect.any(String),
      kind: 'income',
      line: 'surgery',
      categoryId: null,
      amountBani: 150_000,
      note: null,
      occurredAt: expect.any(String),
    });
    // A time sent by the client is ignored.
    expect(Date.parse(income.body.data.occurredAt)).toBeGreaterThanOrEqual(
      before - 5000,
    );
    await doctor
      .post('/api/money/income')
      .send({ line: 'aesthetic', amountBani: 80_000, note: 'Procent clinică' })
      .expect(201);
    await doctor
      .post('/api/money/expenses')
      .send({ categoryId: consumables.id, amountBani: 12_000, note: 'Ace' })
      .expect(201);

    await doctor
      .post('/api/money/income')
      .send({ line: 'dental', amountBani: 1 })
      .expect(400);
    const unknown = await doctor
      .post('/api/money/expenses')
      .send({ categoryId: MISSING, amountBani: 100 })
      .expect(400);
    expect(unknown.body.error.code).toBe('invalid_category');
    await doctor
      .post('/api/money/expenses')
      .send({ categoryId: retired.id, amountBani: 100 })
      .expect(400);

    const history = await new AuditRepository(db).history(
      tenantId,
      'money_entry',
      income.body.data.id,
    );
    expect(history.map((entry) => entry.action)).toEqual(['create']);

    const month = await doctor.get(`/api/money?month=${thisMonth}`).expect(200);
    expect(month.body.data).toMatchObject({
      month: thisMonth,
      income: { surgery: 150_000, aesthetic: 80_000, total: 230_000 },
      expenses: { total: 12_000, byCategory: { [consumables.id]: 12_000 } },
      balance: 218_000,
    });
    expect(month.body.data.entries).toHaveLength(3);
    // Newest first.
    expect(month.body.data.entries[0].kind).toBe('expense');
  });

  it('keeps each practice to its own register', async () => {
    const [consumables] = (await doctor.get('/api/money/categories')).body.data;
    const foreign = await otherDoctor
      .post('/api/money/expenses')
      .send({ categoryId: consumables.id, amountBani: 100 })
      .expect(400);
    expect(foreign.body.error.code).toBe('invalid_category');
    await otherDoctor
      .put(`/api/money/categories/${consumables.id}`)
      .send({ name: 'Furat' })
      .expect(404);
    const month = await otherDoctor
      .get(`/api/money?month=${thisMonth}`)
      .expect(200);
    expect(month.body.data.entries).toEqual([]);
    const entry = (await doctor.get(`/api/money?month=${thisMonth}`)).body.data
      .entries[0];
    await otherDoctor.delete(`/api/money/${entry.id}`).expect(404);
  });

  it('removes an entry saved by mistake', async () => {
    const entry = (await doctor.get(`/api/money?month=${thisMonth}`)).body.data
      .entries[0];
    await doctor.delete(`/api/money/${entry.id}`).expect(204);
    await doctor.delete(`/api/money/${entry.id}`).expect(404);
    await doctor.delete('/api/money/nope').expect(404);
    const history = await new AuditRepository(db).history(
      tenantId,
      'money_entry',
      entry.id,
    );
    expect(history.map((h) => h.action)).toEqual(['create', 'delete']);
    expect(
      (await doctor.get(`/api/money?month=${thisMonth}`)).body.data.entries,
    ).toHaveLength(2);
  });

  it('shows an empty earlier month and refuses a bad month', async () => {
    const empty = await doctor.get('/api/money?month=2020-01').expect(200);
    expect(empty.body.data).toMatchObject({ entries: [], balance: 0 });
    const bad = await doctor.get('/api/money?month=2020-1').expect(400);
    expect(bad.body.error.code).toBe('invalid_month');
  });

  it('passes on database errors other than a duplicate name', async () => {
    await expect(
      service.createCategory(MISSING, { name: 'Orfan', active: true }),
    ).rejects.toThrow();
    await expect(
      service.updateCategory(tenantId, 'not-a-uuid', {
        name: 'X',
        active: true,
      }),
    ).rejects.toThrow();
  });
});
