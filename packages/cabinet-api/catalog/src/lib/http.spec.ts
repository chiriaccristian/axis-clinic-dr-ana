import {
  AuthService,
  createAuthRouter,
  createRequireUser,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { createCabinetApp } from '@org/cabinet-api-core';
import { tenants, users, type Db } from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import request from 'supertest';
import { Catalog } from './catalog';
import { createCatalogRouter } from './http';

type Agent = ReturnType<typeof request.agent>;

/** Accepts a credential equal to a listed, fictional address. */
const google: GoogleVerifier = {
  verify: async (credential) => ({
    email: credential,
    emailVerified: true,
    name: null,
  }),
};

describe('catalog routes', () => {
  let db: Db;
  let close: () => Promise<void>;
  let app: ReturnType<typeof createCabinetApp>;
  let doctor: Agent;
  let otherDoctor: Agent;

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
    // A second practice, to prove one never sees the other's rows.
    const [other] = await db
      .insert(tenants)
      .values({ name: 'Alt cabinet' })
      .returning();
    await db
      .insert(users)
      .values({ tenantId: other.id, email: 'alt@example.com', role: 'owner' });

    const options = { secureCookies: false, googleClientId: 'id' };
    app = createCabinetApp({
      logError: () => undefined,
      mount: (api) => {
        api.use(createAuthRouter(auth, options));
        api.use(
          createCatalogRouter(
            new Catalog(db),
            createRequireUser(auth, options),
          ),
        );
      },
    });
    doctor = await login('doctor@example.com');
    otherDoctor = await login('alt@example.com');
  });

  afterAll(() => close());

  it('needs a session', async () => {
    expect((await request(app).get('/api/settings/practice')).status).toBe(401);
    for (const path of ['/api/locations', '/api/procedures']) {
      expect((await request(app).get(path)).status).toBe(401);
      expect((await request(app).post(path).send({})).status).toBe(401);
    }
  });

  it('adds, lists and edits locations, active ones first', async () => {
    const created = await doctor
      .post('/api/locations')
      .send({ name: 'Clinica Beta', address: 'Str. Exemplu 1' })
      .expect(201);
    await doctor
      .post('/api/locations')
      .send({ name: 'Clinica Alfa' })
      .expect(201);

    const edited = await doctor
      .put(`/api/locations/${created.body.data.id}`)
      .send({ name: 'Clinica Beta', color: '#336699', active: false })
      .expect(200);
    expect(edited.body.data).toMatchObject({
      name: 'Clinica Beta',
      address: null,
      color: '#336699',
      active: false,
    });

    const list = await doctor.get('/api/locations').expect(200);
    expect(list.body.data.map((l: { name: string }) => l.name)).toEqual([
      'Clinica Alfa',
      'Clinica Beta',
    ]);
  });

  it('adds, lists and edits procedures', async () => {
    const created = await doctor
      .post('/api/procedures')
      .send({
        name: 'Extracție molar',
        line: 'surgery',
        durationMin: 45,
        recallDays: 7,
      })
      .expect(201);
    await doctor
      .post('/api/procedures')
      .send({
        name: 'Acid hialuronic',
        line: 'aesthetic',
        durationMin: 30,
        priceBani: 120000,
      })
      .expect(201);

    await doctor
      .put(`/api/procedures/${created.body.data.id}`)
      .send({ name: 'Extracție molar', line: 'surgery', durationMin: 60 })
      .expect(200);

    const list = await doctor.get('/api/procedures').expect(200);
    expect(list.body.data).toEqual([
      expect.objectContaining({
        name: 'Extracție molar',
        durationMin: 60,
        recallDays: null,
      }),
      expect.objectContaining({ name: 'Acid hialuronic', priceBani: 120000 }),
    ]);
  });

  it('refuses invalid input with its code', async () => {
    const location = await doctor.post('/api/locations').send({ name: '' });
    expect(location.status).toBe(400);
    expect(location.body.error.code).toBe('invalid_name');

    const procedure = await doctor
      .post('/api/procedures')
      .send({ name: 'X', line: 'surgery', durationMin: 0 });
    expect(procedure.body.error.code).toBe('invalid_duration');
  });

  it("never shows or changes another practice's rows", async () => {
    const mine = await doctor.get('/api/locations');
    const theirs = await otherDoctor.get('/api/locations').expect(200);
    expect(theirs.body.data).toEqual([]);

    const id = mine.body.data[0].id;
    await otherDoctor
      .put(`/api/locations/${id}`)
      .send({ name: 'Furat' })
      .expect(404);
    const procedures = await doctor.get('/api/procedures');
    await otherDoctor
      .put(`/api/procedures/${procedures.body.data[0].id}`)
      .send({ name: 'Furat', line: 'surgery', durationMin: 30 })
      .expect(404);
    expect((await otherDoctor.get('/api/procedures')).body.data).toEqual([]);
  });

  it('keeps the practice profile per practice', async () => {
    expect((await doctor.get('/api/settings/practice')).body.data).toEqual({
      legalName: null,
      taxId: null,
      tradeRegister: null,
      address: null,
      phone: null,
      doctorName: null,
      doctorTitle: null,
      brandName: null,
      contactEmail: null,
      signOffName: null,
    });
    const profile = {
      legalName: 'Cabinet Exemplu S.R.L.',
      taxId: '12345678',
      tradeRegister: 'J00/000/2026',
      address: 'Str. Exemplu nr. 1, Galați',
      phone: '0700 000 000',
      doctorName: 'Dr. Maria Exemplu',
      doctorTitle: 'medic specialist',
      brandName: 'Clinica Exemplu by Dr. Maria',
      contactEmail: 'contact@example.com',
      signOffName: 'Dr. Maria',
    };
    const saved = await doctor
      .put('/api/settings/practice')
      .send(profile)
      .expect(200);
    expect(saved.body.data).toEqual(profile);
    expect((await doctor.get('/api/settings/practice')).body.data).toEqual(
      profile,
    );
    expect(
      (await otherDoctor.get('/api/settings/practice')).body.data.legalName,
    ).toBeNull();

    const bad = await doctor
      .put('/api/settings/practice')
      .send({ phone: 'x'.repeat(21) });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('invalid_practice_phone');
  });

  it('answers 404 for an id that is not a UUID', async () => {
    await doctor.put('/api/locations/abc').send({ name: 'X' }).expect(404);
    await doctor
      .put('/api/procedures/abc')
      .send({ name: 'X', line: 'surgery', durationMin: 30 })
      .expect(404);
  });
});
