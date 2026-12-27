import {
  AuthService,
  createAuthRouter,
  createRequireUser,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { createCabinetApp } from '@org/cabinet-api-core';
import {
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
import { AppointmentsService } from './appointments.service';
import { createAppointmentsRouter } from './http';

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

describe('appointment routes', () => {
  let db: Db;
  let close: () => Promise<void>;
  let app: ReturnType<typeof createCabinetApp>;
  let doctor: Agent;
  let otherDoctor: Agent;
  let tenantId: string;
  let otherTenant: string;
  let clinic: string;
  let otherClinic: string;
  let extraction: string;
  let otherProcedure: string;
  let patientId: string;

  async function login(email: string): Promise<Agent> {
    const agent = request.agent(app);
    await agent
      .post('/api/auth/google')
      .send({ credential: email })
      .expect(200);
    return agent;
  }

  const day =
    '?from=2026-12-23T00:00:00%2B02:00&to=2026-12-24T00:00:00%2B02:00';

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
          createAppointmentsRouter(
            new AppointmentsService(db, patients),
            requireUser,
          ),
        );
      },
    });
    doctor = await login('doctor@example.com');
    otherDoctor = await login('alt@example.com');
    tenantId = (await doctor.get('/api/auth/me')).body.data.tenantId;

    const color = '#62303f';
    [clinic, otherClinic] = (
      await db
        .insert(locations)
        .values([
          { tenantId, name: 'Clinica Alfa', color },
          { tenantId: otherTenant, name: 'Clinica Străină', color },
        ])
        .returning()
    ).map((row) => row.id);
    [extraction, otherProcedure] = (
      await db
        .insert(procedures)
        .values([
          { tenantId, name: 'Extracție', line: 'surgery', durationMin: 45 },
          {
            tenantId: otherTenant,
            name: 'Străină',
            line: 'aesthetic',
            durationMin: 30,
          },
        ])
        .returning()
    ).map((row) => row.id);
    patientId = (
      await doctor
        .post('/api/patients')
        .send({ lastName: 'Popescu', firstName: 'Ioana', ...contact })
    ).body.data.id;
  });

  afterAll(() => close());

  it('needs a session', async () => {
    expect((await request(app).get(`/api/appointments${day}`)).status).toBe(
      401,
    );
    expect((await request(app).post('/api/appointments').send({})).status).toBe(
      401,
    );
  });

  it('books, lists by day with names, and audits', async () => {
    const created = await doctor
      .post('/api/appointments')
      .send({
        startsAt: '2026-12-23T10:00:00+02:00',
        durationMin: 45,
        locationId: clinic,
        procedureId: extraction,
        patientId,
      })
      .expect(201);
    expect(created.body.data).toEqual({
      id: expect.any(String),
      startsAt: '2026-12-23T08:00:00.000Z',
      endsAt: '2026-12-23T08:45:00.000Z',
      status: 'scheduled',
      location: { id: clinic, name: 'Clinica Alfa', color: '#62303f' },
      procedure: { id: extraction, name: 'Extracție', line: 'surgery' },
      patient: { id: patientId, lastName: 'Popescu', firstName: 'Ioana' },
    });

    // A blocked slot without patient or procedure, earlier that day.
    await doctor
      .post('/api/appointments')
      .send({
        startsAt: '2026-12-23T08:00:00+02:00',
        durationMin: 60,
        locationId: clinic,
      })
      .expect(201);
    // The next day: outside the range.
    await doctor
      .post('/api/appointments')
      .send({
        startsAt: '2026-12-24T08:00:00+02:00',
        durationMin: 30,
        locationId: clinic,
      })
      .expect(201);

    const list = await doctor.get(`/api/appointments${day}`).expect(200);
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data[0]).toMatchObject({ procedure: null, patient: null });
    expect(list.body.data[1].patient.lastName).toBe('Popescu');

    const history = await new AuditRepository(db).history(
      tenantId,
      'appointment',
      created.body.data.id,
    );
    expect(history.map((entry) => entry.action)).toEqual(['create']);
  });

  it("lists a patient's visits for the record, newest first", async () => {
    await doctor
      .post('/api/appointments')
      .send({
        startsAt: '2026-11-02T09:00:00+02:00',
        durationMin: 30,
        locationId: clinic,
        patientId,
      })
      .expect(201);
    const history = await doctor
      .get(`/api/patients/${patientId}/appointments`)
      .expect(200);
    expect(
      history.body.data.map((a: { startsAt: string }) => a.startsAt),
    ).toEqual(['2026-12-23T08:00:00.000Z', '2026-11-02T07:00:00.000Z']);
    expect(history.body.data[0].procedure.name).toBe('Extracție');
    await otherDoctor
      .get(`/api/patients/${patientId}/appointments`)
      .expect(404);
    await doctor.get('/api/patients/nope/appointments').expect(404);
    await request(app)
      .get(`/api/patients/${patientId}/appointments`)
      .expect(401);
  });

  it('moves and cancels an appointment', async () => {
    const [, booked] = (await doctor.get(`/api/appointments${day}`)).body.data;
    const moved = await doctor
      .put(`/api/appointments/${booked.id}`)
      .send({
        startsAt: '2026-12-23T12:00:00+02:00',
        durationMin: 30,
        locationId: clinic,
        procedureId: extraction,
        patientId,
        status: 'cancelled',
      })
      .expect(200);
    expect(moved.body.data).toMatchObject({
      startsAt: '2026-12-23T10:00:00.000Z',
      endsAt: '2026-12-23T10:30:00.000Z',
      status: 'cancelled',
    });
    const history = await new AuditRepository(db).history(
      tenantId,
      'appointment',
      booked.id,
    );
    expect(history.map((entry) => entry.action)).toEqual(['create', 'update']);
  });

  it('refuses bad input, ranges and references from another practice', async () => {
    const base = {
      startsAt: '2026-12-23T10:00:00+02:00',
      durationMin: 30,
      locationId: clinic,
    };
    const code = async (body: object) =>
      (await doctor.post('/api/appointments').send(body)).body.error.code;
    expect(await code({ ...base, startsAt: '2026-12-23 10:00' })).toBe(
      'invalid_start',
    );
    expect(await code({ ...base, locationId: otherClinic })).toBe(
      'invalid_location',
    );
    expect(await code({ ...base, procedureId: otherProcedure })).toBe(
      'invalid_procedure',
    );
    expect(await code({ ...base, patientId: otherClinic })).toBe(
      'invalid_patient',
    );
    const range = await doctor.get(
      '/api/appointments?from=2026-12-23T00:00:00Z',
    );
    expect(range.status).toBe(400);
    expect(range.body.error.code).toBe('invalid_range');
  });

  it("never shows or changes another practice's appointments", async () => {
    const [first] = (await doctor.get(`/api/appointments${day}`)).body.data;
    expect(
      (await otherDoctor.get(`/api/appointments${day}`)).body.data,
    ).toEqual([]);
    await otherDoctor
      .put(`/api/appointments/${first.id}`)
      .send({
        startsAt: '2026-12-23T10:00:00+02:00',
        durationMin: 30,
        locationId: otherClinic,
      })
      .expect(404);
    await doctor.put('/api/appointments/abc').send({}).expect(404);
  });
});
