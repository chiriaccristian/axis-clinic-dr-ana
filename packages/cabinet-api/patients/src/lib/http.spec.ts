import {
  AuthService,
  createAuthRouter,
  createRequireUser,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { createCabinetApp } from '@org/cabinet-api-core';
import {
  AuditRepository,
  patients,
  tenants,
  users,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { createPatientsRouter } from './http';
import { PatientCrypto } from './patient-crypto';
import { LIST_LIMIT, PatientsService } from './patients.service';

type Agent = ReturnType<typeof request.agent>;

/** Accepts a credential equal to a listed, fictional address. */
const google: GoogleVerifier = {
  verify: async (credential) => ({
    email: credential,
    emailVerified: true,
    name: null,
  }),
};

const ioana = {
  lastName: 'Popescu',
  firstName: 'Ioana',
  phone: '0712 345 678',
  email: 'ioana@example.test',
  birthDate: '1990-02-28',
  medicalNotes: 'Hipertensiune',
};
/** The required contact fields for the other fictional patients. */
const contact = {
  phone: '0733 000 111',
  email: 'pacient@example.test',
  birthDate: '1985-05-05',
};

describe('patient routes', () => {
  let db: Db;
  let close: () => Promise<void>;
  let app: ReturnType<typeof createCabinetApp>;
  let doctor: Agent;
  let otherDoctor: Agent;
  let tenantId: string;
  let doctorId: string;
  let service: PatientsService;

  async function login(email: string): Promise<Agent> {
    const agent = request.agent(app);
    await agent
      .post('/api/auth/google')
      .send({ credential: email })
      .expect(200);
    return agent;
  }

  const search = (agent: Agent, query: unknown) =>
    agent.post('/api/patients/search').send({ query });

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
    service = new PatientsService(db, new PatientCrypto(randomBytes(32)));
    app = createCabinetApp({
      logError: () => undefined,
      mount: (api) => {
        api.use(createAuthRouter(auth, options));
        api.use(
          createPatientsRouter(service, createRequireUser(auth, options)),
        );
      },
    });
    doctor = await login('doctor@example.com');
    otherDoctor = await login('alt@example.com');
    const me = await doctor.get('/api/auth/me');
    tenantId = me.body.data.tenantId;
    doctorId = me.body.data.id;
  });

  afterAll(() => close());

  it('needs a session', async () => {
    expect((await request(app).get('/api/patients')).status).toBe(401);
    expect((await request(app).post('/api/patients').send(ioana)).status).toBe(
      401,
    );
  });

  it('creates a patient, stored encrypted, and audits the access', async () => {
    const created = await doctor.post('/api/patients').send(ioana).expect(201);
    const id = created.body.data.id;
    expect(created.body.data).toMatchObject({
      ...ioana,
      address: null,
      number: 1,
    });

    const [row] = await db.select().from(patients);
    expect(row.data).not.toContain('Popescu');
    expect(row.data).not.toContain('Penicilin');
    expect(row.createdBy).toBe(doctorId);

    const read = await doctor.get(`/api/patients/${id}`).expect(200);
    expect(read.body.data.medicalNotes).toBe('Hipertensiune');

    const history = await new AuditRepository(db).history(
      tenantId,
      'patient',
      id,
    );
    expect(history.map((entry) => entry.action)).toEqual(['create', 'read']);
  });

  it('lists the patients changed last, without medical fields', async () => {
    const list = await doctor.get('/api/patients').expect(200);
    expect(list.body.data).toEqual([
      {
        id: expect.any(String),
        lastName: 'Popescu',
        firstName: 'Ioana',
        phone: '0712 345 678',
        birthDate: '1990-02-28',
      },
    ]);
  });

  it('searches by name prefix and phone, sorted by name', async () => {
    await doctor
      .post('/api/patients')
      .send({ lastName: 'Popa', firstName: 'Andrei', ...contact })
      .expect(201);
    const byName = await search(doctor, 'pop').expect(200);
    expect(
      byName.body.data.map((p: { lastName: string }) => p.lastName),
    ).toEqual(['Popa', 'Popescu']);
    expect((await search(doctor, 'Ioana Pop')).body.data).toHaveLength(1);
    expect((await search(doctor, '+40712345678')).body.data).toHaveLength(1);
    expect((await search(doctor, 'Ionescu')).body.data).toEqual([]);
    expect((await search(doctor, 'p')).body.data).toEqual([]);
    expect((await search(doctor, '  ')).body.data).toHaveLength(2);
  });

  it('refuses a missing or too long query', async () => {
    const missing = await search(doctor, undefined);
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('invalid_query');
    expect((await search(doctor, 'x'.repeat(101))).status).toBe(400);
  });

  it('updates a patient and its search', async () => {
    const [{ id }] = (await search(doctor, 'andrei')).body.data;
    const updated = await doctor
      .put(`/api/patients/${id}`)
      .send({
        lastName: 'Popa',
        firstName: 'Mihai',
        ...contact,
        birthDate: '1985-06-06',
      })
      .expect(200);
    expect(updated.body.data).toMatchObject({
      firstName: 'Mihai',
      birthDate: '1985-06-06',
    });
    expect((await search(doctor, 'andrei')).body.data).toEqual([]);
    expect((await search(doctor, 'mihai')).body.data).toHaveLength(1);
    const history = await new AuditRepository(db).history(
      tenantId,
      'patient',
      id,
    );
    expect(history.map((entry) => entry.action)).toEqual(['create', 'update']);
  });

  it('refuses invalid input with its code', async () => {
    const created = await doctor
      .post('/api/patients')
      .send({ lastName: 'Popescu' });
    expect(created.status).toBe(400);
    expect(created.body.error.code).toBe('invalid_first_name');
    const noPhone = await doctor
      .post('/api/patients')
      .send({ ...ioana, phone: '' });
    expect(noPhone.status).toBe(400);
    expect(noPhone.body.error.code).toBe('missing_phone');
  });

  it("never shows or changes another practice's patients", async () => {
    const [{ id }] = (await doctor.get('/api/patients')).body.data;
    expect((await otherDoctor.get('/api/patients')).body.data).toEqual([]);
    expect((await search(otherDoctor, 'popescu')).body.data).toEqual([]);
    await otherDoctor.get(`/api/patients/${id}`).expect(404);
    await otherDoctor.put(`/api/patients/${id}`).send(ioana).expect(404);
  });

  it('looks up names and existence within the practice only', async () => {
    const [first] = (await doctor.get('/api/patients')).body.data;
    const otherTenant = (await otherDoctor.get('/api/auth/me')).body.data
      .tenantId;
    const names = await service.names(tenantId, [first.id, first.id]);
    expect([...names.values()]).toEqual([first]);
    expect((await service.names(otherTenant, [first.id])).size).toBe(0);
    expect((await service.names(tenantId, [])).size).toBe(0);
    expect(await service.exists(tenantId, first.id)).toBe(true);
    expect(await service.exists(otherTenant, first.id)).toBe(false);
  });

  it('numbers patients per practice and never reuses a number', async () => {
    const actor = { tenantId, userId: doctorId };
    const input = {
      ...contact,
      lastName: 'Număr',
      firstName: 'Test',
      address: null,
      medicalNotes: null,
    };
    const a = await service.create(actor, input);
    const b = await service.create(actor, input);
    expect(b.number).toBe(a.number + 1);
    expect(await service.remove(actor, b.id)).toBe(true);
    const c = await service.create(actor, input);
    expect(c.number).toBe(b.number + 1);
    expect((await service.get(actor, c.id))?.number).toBe(c.number);

    const other = (await otherDoctor.get('/api/auth/me')).body.data;
    const first = await service.create(
      { tenantId: other.tenantId, userId: other.id },
      input,
    );
    expect(first.number).toBe(1);
  });

  it('answers 404 for an id that is not a UUID', async () => {
    await doctor.get('/api/patients/abc').expect(404);
    await doctor.put('/api/patients/abc').send(ioana).expect(404);
  });

  it(`shows at most ${LIST_LIMIT} patients`, async () => {
    for (let i = 0; i < LIST_LIMIT; i++)
      await doctor
        .post('/api/patients')
        .send({ lastName: 'Test', firstName: `Pacient ${i}`, ...contact });
    expect((await doctor.get('/api/patients')).body.data).toHaveLength(
      LIST_LIMIT,
    );
    expect((await search(doctor, 'test')).body.data).toHaveLength(LIST_LIMIT);
  });
});
