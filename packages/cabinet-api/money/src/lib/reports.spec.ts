import {
  AuthService,
  createAuthRouter,
  createRequireUser,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { createCabinetApp } from '@org/cabinet-api-core';
import {
  appointments,
  locations,
  moneyEntries,
  patients,
  procedures,
  tenants,
  users,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createMoneyRouter } from './http';
import { MoneyService } from './money.service';
import { ReportsService } from './reports.service';

type Agent = ReturnType<typeof request.agent>;

const google: GoogleVerifier = {
  verify: async (credential) => ({
    email: credential,
    emailVerified: true,
    name: null,
  }),
};

describe('monthly report', () => {
  let db: Db;
  let close: () => Promise<void>;
  let app: ReturnType<typeof createCabinetApp>;
  let doctor: Agent;
  let otherDoctor: Agent;
  let tenantId: string;
  let otherTenant: string;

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
    otherTenant = other.id;
    await db
      .insert(users)
      .values({ tenantId: other.id, email: 'alt@example.com', role: 'owner' });
    const options = { secureCookies: false, googleClientId: 'id' };
    const money = new MoneyService(db);
    app = createCabinetApp({
      logError: () => undefined,
      mount: (api) => {
        api.use(createAuthRouter(auth, options));
        api.use(
          createMoneyRouter(
            money,
            createRequireUser(auth, options),
            new ReportsService(db, money),
          ),
        );
      },
    });
    doctor = await login('doctor@example.com');
    otherDoctor = await login('alt@example.com');
    tenantId = (await doctor.get('/api/auth/me')).body.data.tenantId;
  });

  afterAll(() => close());

  it('needs a session and a valid month', async () => {
    await request(app).get('/api/reports/monthly?month=2026-11').expect(401);
    const bad = await doctor.get('/api/reports/monthly?month=2026-13');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('invalid_month');
  });

  it('adds up money, visits and new patients for the month', async () => {
    const categories = (await doctor.get('/api/money/categories')).body
      .data as { id: string; name: string }[];
    const consumables = categories.find((c) => c.name === 'Consumabile')?.id;
    const transport = categories.find((c) => c.name === 'Transport')?.id;
    const at = (iso: string) => new Date(iso);
    await db.insert(moneyEntries).values([
      // November in Bucharest, including its first minutes (UTC October).
      {
        tenantId,
        kind: 'income',
        line: 'surgery',
        amountBani: 250_000,
        occurredAt: at('2026-10-31T22:30:00Z'),
      },
      {
        tenantId,
        kind: 'income',
        line: 'aesthetic',
        amountBani: 90_000,
        occurredAt: at('2026-11-12T10:00:00Z'),
      },
      {
        tenantId,
        kind: 'expense',
        categoryId: consumables,
        amountBani: 42_050,
        occurredAt: at('2026-11-14T10:00:00Z'),
      },
      {
        tenantId,
        kind: 'expense',
        categoryId: transport,
        amountBani: 18_000,
        occurredAt: at('2026-11-20T10:00:00Z'),
      },
      // October.
      {
        tenantId,
        kind: 'income',
        line: 'surgery',
        amountBani: 100_000,
        occurredAt: at('2026-10-10T10:00:00Z'),
      },
      {
        tenantId,
        kind: 'expense',
        categoryId: transport,
        amountBani: 5_000,
        occurredAt: at('2026-10-11T10:00:00Z'),
      },
      // December: outside both.
      {
        tenantId,
        kind: 'income',
        line: 'surgery',
        amountBani: 777,
        occurredAt: at('2026-11-30T22:30:00Z'),
      },
    ]);

    const [alfa, beta, foreign] = (
      await db
        .insert(locations)
        .values([
          { tenantId, name: 'Clinica Alfa', color: '#62303f' },
          { tenantId, name: 'Studio Beta', color: '#8a6d5b' },
          { tenantId: otherTenant, name: 'Străină', color: '#000000' },
        ])
        .returning()
    ).map((row) => row.id);
    const [extraction, botox] = (
      await db
        .insert(procedures)
        .values([
          { tenantId, name: 'Extracție', line: 'surgery', durationMin: 45 },
          {
            tenantId,
            name: 'Toxină botulinică',
            line: 'aesthetic',
            durationMin: 30,
          },
        ])
        .returning()
    ).map((row) => row.id);
    const visit = (
      locationId: string,
      procedureId: string | null,
      startsAt: string,
      status: 'scheduled' | 'done' | 'cancelled' | 'no_show',
      tenant = tenantId,
    ) => ({
      tenantId: tenant,
      locationId,
      procedureId,
      startsAt: at(startsAt),
      endsAt: new Date(at(startsAt).getTime() + 30 * 60_000),
      status,
    });
    await db
      .insert(appointments)
      .values([
        visit(alfa, extraction, '2026-11-02T08:00:00Z', 'done'),
        visit(alfa, extraction, '2026-11-03T08:00:00Z', 'done'),
        visit(beta, botox, '2026-11-04T08:00:00Z', 'done'),
        visit(beta, null, '2026-11-05T08:00:00Z', 'done'),
        visit(alfa, botox, '2026-11-06T08:00:00Z', 'no_show'),
        visit(alfa, botox, '2026-11-07T08:00:00Z', 'cancelled'),
        visit(alfa, botox, '2026-11-29T08:00:00Z', 'scheduled'),
        visit(alfa, extraction, '2026-12-01T08:00:00Z', 'done'),
        visit(foreign, null, '2026-11-02T08:00:00Z', 'done', otherTenant),
      ]);
    await db.insert(patients).values([
      {
        id: randomUUID(),
        tenantId,
        number: 902,
        data: 'x',
        createdAt: at('2026-11-15T10:00:00Z'),
      },
      {
        id: randomUUID(),
        tenantId,
        number: 903,
        data: 'x',
        createdAt: at('2026-12-15T10:00:00Z'),
      },
      {
        id: randomUUID(),
        tenantId: otherTenant,
        number: 904,
        data: 'x',
        createdAt: at('2026-11-15T10:00:00Z'),
      },
    ]);

    const report = await doctor
      .get('/api/reports/monthly?month=2026-11')
      .expect(200);
    expect(report.body.data).toEqual({
      month: '2026-11',
      money: {
        income: { surgery: 250_000, aesthetic: 90_000, total: 340_000 },
        expenses: {
          total: 60_050,
          byCategory: [
            { name: 'Consumabile', bani: 42_050 },
            { name: 'Transport', bani: 18_000 },
          ],
        },
        balance: 279_950,
      },
      previous: {
        month: '2026-10',
        income: 100_000,
        expenses: 5_000,
        balance: 95_000,
      },
      visits: {
        done: 4,
        noShow: 1,
        cancelled: 1,
        scheduled: 1,
        byLine: { surgery: 2, aesthetic: 1, none: 1 },
        byLocation: [
          { name: 'Clinica Alfa', count: 2 },
          { name: 'Studio Beta', count: 2 },
        ],
        byProcedure: [
          { name: 'Extracție', line: 'surgery', count: 2 },
          { name: 'Toxină botulinică', line: 'aesthetic', count: 1 },
        ],
      },
      newPatients: 1,
    });

    const theirs = await otherDoctor
      .get('/api/reports/monthly?month=2026-11')
      .expect(200);
    expect(theirs.body.data.visits).toMatchObject({ done: 1, noShow: 0 });
    expect(theirs.body.data.money.income.total).toBe(0);
    expect(theirs.body.data.newPatients).toBe(1);
  });

  it('names a deleted kind of expense with an empty name', async () => {
    const reports = new ReportsService(db, {
      month: async (_t: string, month: string) => ({
        month,
        entries: [],
        income: { surgery: 0, aesthetic: 0, total: 0 },
        expenses: { total: 5, byCategory: { gone: 5 } },
        balance: -5,
      }),
      categories: async () => [],
    } as unknown as MoneyService);
    const report = await reports.monthly(tenantId, '2027-01');
    expect(report.money.expenses.byCategory).toEqual([{ name: '', bani: 5 }]);
    await expect(reports.monthly(tenantId, 'bad')).rejects.toThrow(
      'invalid month',
    );
  });
});
