import {
  AuthService,
  createAuthRouter,
  createRequireUser,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { createCabinetApp } from '@org/cabinet-api-core';
import {
  appointments,
  AuditRepository,
  locations,
  procedures,
  tenants,
  users,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import {
  createPatientsRouter,
  PatientCrypto,
  PatientsService,
} from '@org/cabinet-api-patients';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { RecallsService } from './recalls.service';
import { createRecallsRouter } from './recalls-http';

type Agent = ReturnType<typeof request.agent>;

const google: GoogleVerifier = {
  verify: async (credential) => ({
    email: credential,
    emailVerified: true,
    name: null,
  }),
};

/** The fields every patient needs (fictional). */
const contact = {
  phone: '0712 345 678',
  email: 'pacient@example.test',
  birthDate: '1990-02-28',
};

describe('recall routes', () => {
  let db: Db;
  let close: () => Promise<void>;
  let app: ReturnType<typeof createCabinetApp>;
  let doctor: Agent;
  let otherDoctor: Agent;
  let tenantId: string;
  let clinic: string;
  let botox: string;
  let control: string;
  let filler: string;
  let ioana: string;
  let mihai: string;

  async function login(email: string): Promise<Agent> {
    const agent = request.agent(app);
    await agent
      .post('/api/auth/google')
      .send({ credential: email })
      .expect(200);
    return agent;
  }

  async function visit(
    patientId: string | null,
    procedureId: string | null,
    startsAt: string,
    status: 'scheduled' | 'done' | 'cancelled' = 'done',
  ): Promise<string> {
    const start = new Date(startsAt);
    const [row] = await db
      .insert(appointments)
      .values({
        tenantId,
        locationId: clinic,
        patientId,
        procedureId,
        startsAt: start,
        endsAt: new Date(start.getTime() + 30 * 60_000),
        status,
      })
      .returning({ id: appointments.id });
    return row.id;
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
    const requireUser = createRequireUser(auth, options);
    const patients = new PatientsService(
      db,
      new PatientCrypto(randomBytes(32)),
    );
    app = createCabinetApp({
      logError: () => undefined,
      mount: (api) => {
        api.use(createAuthRouter(auth, options));
        api.use(createPatientsRouter(patients, requireUser));
        api.use(
          createRecallsRouter(new RecallsService(db, patients), requireUser),
        );
      },
    });
    doctor = await login('doctor@example.com');
    otherDoctor = await login('alt@example.com');
    tenantId = (await doctor.get('/api/auth/me')).body.data.tenantId;

    [clinic] = (
      await db
        .insert(locations)
        .values({ tenantId, name: 'Clinica Alfa', color: '#62303f' })
        .returning()
    ).map((row) => row.id);
    [botox, control, filler] = (
      await db
        .insert(procedures)
        .values([
          {
            tenantId,
            name: 'Toxină botulinică',
            line: 'aesthetic',
            durationMin: 30,
            recallDays: 120,
          },
          {
            tenantId,
            name: 'Control',
            line: 'surgery',
            durationMin: 15,
            recallDays: 7,
          },
          // No recall interval: never recalled.
          { tenantId, name: 'Consult', line: 'surgery', durationMin: 30 },
        ])
        .returning()
    ).map((row) => row.id);
    ioana = (
      await doctor
        .post('/api/patients')
        .send({ lastName: 'Popescu', firstName: 'Ioana', ...contact })
    ).body.data.id;
    mihai = (
      await doctor
        .post('/api/patients')
        .send({ lastName: 'Ionescu', firstName: 'Mihai', ...contact })
    ).body.data.id;
  });

  afterAll(() => close());

  it('needs a session', async () => {
    await request(app).get('/api/recalls').expect(401);
  });

  it('lists who is due again, earliest first, until rebooked or dismissed', async () => {
    // Ioana: botox done twice; only the later visit counts.
    await visit(ioana, botox, '2026-06-01T08:00:00.000Z');
    const lastBotox = await visit(ioana, botox, '2026-09-01T08:00:00.000Z');
    // Mihai: control done, rebooked later → no recall for it.
    await visit(mihai, control, '2026-12-01T08:00:00.000Z');
    await visit(mihai, control, '2026-12-28T08:00:00.000Z', 'scheduled');
    // Mihai: botox done, the later booking was cancelled → still due.
    const mihaiBotox = await visit(mihai, botox, '2026-10-10T21:30:00.000Z');
    await visit(mihai, botox, '2027-01-20T08:00:00.000Z', 'cancelled');
    // Not recalls: no interval, scheduled only, no patient.
    await visit(ioana, filler, '2026-11-01T08:00:00.000Z');
    await visit(ioana, control, '2027-01-02T08:00:00.000Z', 'scheduled');
    await visit(null, control, '2026-11-01T08:00:00.000Z');

    const list = await doctor.get('/api/recalls').expect(200);
    expect(list.body.data).toEqual([
      {
        appointmentId: lastBotox,
        dueOn: '2026-12-30',
        lastVisitAt: '2026-09-01T08:00:00.000Z',
        patient: { id: ioana, lastName: 'Popescu', firstName: 'Ioana' },
        procedure: { id: botox, name: 'Toxină botulinică', line: 'aesthetic' },
      },
      {
        appointmentId: mihaiBotox,
        // 21:30 UTC on 10 Oct is already 11 Oct in Bucharest.
        dueOn: '2027-02-08',
        lastVisitAt: '2026-10-10T21:30:00.000Z',
        patient: { id: mihai, lastName: 'Ionescu', firstName: 'Mihai' },
        procedure: { id: botox, name: 'Toxină botulinică', line: 'aesthetic' },
      },
    ]);
    expect(
      (await otherDoctor.get('/api/recalls').expect(200)).body.data,
    ).toEqual([]);

    const service = new RecallsService(db, {} as PatientsService);
    expect(await service.dueCount(tenantId, '2026-12-29')).toBe(0);
    expect(await service.dueCount(tenantId, '2026-12-30')).toBe(1);
    expect(await service.dueCount(tenantId, '2027-12-31')).toBe(2);

    await otherDoctor.post(`/api/recalls/${lastBotox}/dismiss`).expect(404);
    await doctor.post('/api/recalls/nope/dismiss').expect(404);
    await doctor.post(`/api/recalls/${lastBotox}/dismiss`).expect(204);
    // Already dismissed: no longer an open recall.
    await doctor.post(`/api/recalls/${lastBotox}/dismiss`).expect(404);
    const after = await doctor.get('/api/recalls').expect(200);
    expect(
      after.body.data.map((r: { appointmentId: string }) => r.appointmentId),
    ).toEqual([mihaiBotox]);
    const history = await new AuditRepository(db).history(
      tenantId,
      'appointment',
      lastBotox,
    );
    expect(history.map((entry) => entry.action)).toEqual(['update']);
  });

  it('skips a recall whose patient is gone from the practice', async () => {
    const service = new RecallsService(db, {
      names: async () => new Map(),
    } as unknown as PatientsService);
    expect(await service.list(tenantId)).toEqual([]);
  });
});
