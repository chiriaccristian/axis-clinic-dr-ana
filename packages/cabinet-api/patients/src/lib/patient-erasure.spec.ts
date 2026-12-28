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
  consentDocuments,
  consentSignatures,
  consentTemplates,
  consentTemplateVersions,
  locations,
  moneyEntries,
  patientPhotos,
  patients,
  tenants,
  users,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import { eq } from 'drizzle-orm';
import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { createPatientsRouter } from './http';
import { PatientCrypto } from './patient-crypto';
import { PatientsService, type RemoveFiles } from './patients.service';

type Agent = ReturnType<typeof request.agent>;

const google: GoogleVerifier = {
  verify: async (credential) => ({
    email: credential,
    emailVerified: true,
    name: null,
  }),
};

describe('deleting a patient with the whole history', () => {
  let db: Db;
  let close: () => Promise<void>;
  let doctor: Agent;
  let otherDoctor: Agent;
  let tenantId: string;
  let doctorId: string;
  let locationId: string;
  let versionId: string;
  const removed: string[][] = [];
  let failFiles = false;
  const removeFiles: RemoveFiles = async (paths) => {
    if (failFiles) throw new Error('bucket down');
    removed.push(paths);
  };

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
    const service = new PatientsService(
      db,
      new PatientCrypto(randomBytes(32)),
      removeFiles,
    );
    const app = createCabinetApp({
      logError: () => undefined,
      mount: (api) => {
        api.use(createAuthRouter(auth, options));
        api.use(
          createPatientsRouter(service, createRequireUser(auth, options)),
        );
      },
    });
    const login = async (email: string) => {
      const agent = request.agent(app);
      await agent
        .post('/api/auth/google')
        .send({ credential: email })
        .expect(200);
      return agent;
    };
    doctor = await login('doctor@example.com');
    otherDoctor = await login('alt@example.com');
    const me = (await doctor.get('/api/auth/me')).body.data;
    tenantId = me.tenantId;
    doctorId = me.id;

    const [location] = await db
      .insert(locations)
      .values({ tenantId, name: 'Clinica Test', color: '#000000' })
      .returning();
    locationId = location.id;
    const [template] = await db
      .insert(consentTemplates)
      .values({ tenantId, key: 'test', name: 'Formular test' })
      .returning();
    const [version] = await db
      .insert(consentTemplateVersions)
      .values({
        tenantId,
        templateId: template.id,
        version: 1,
        body: {},
        sha256: 'x',
      })
      .returning();
    versionId = version.id;
  });

  afterAll(() => close());

  /** A fictional patient with one of every kind of history. */
  async function patientWithHistory(lastName: string): Promise<string> {
    const created = await doctor
      .post('/api/patients')
      .send({
        lastName,
        firstName: 'Ioana',
        phone: '0712 345 678',
        email: 'ioana@example.test',
        birthDate: '1990-02-28',
      })
      .expect(201);
    const patientId: string = created.body.data.id;
    await db.insert(appointments).values({
      tenantId,
      locationId,
      patientId,
      startsAt: new Date('2026-11-02T08:00:00Z'),
      endsAt: new Date('2026-11-02T09:00:00Z'),
    });
    await db.insert(patientPhotos).values({
      tenantId,
      patientId,
      objectPath: `${tenantId}/${patientId}/photo-1`,
      contentType: 'image/jpeg',
      sizeBytes: 10,
      status: 'ready',
    });
    const [signed] = await db
      .insert(consentDocuments)
      .values({
        tenantId,
        patientId,
        templateVersionId: versionId,
        sequence: 1,
        status: 'completed',
        answers: 'sealed',
      })
      .returning();
    await db.insert(consentSignatures).values({
      tenantId,
      documentId: signed.id,
      blockId: 'patient',
      role: 'patient',
      userId: doctorId,
      image: 'sealed',
    });
    await db.insert(consentDocuments).values({
      tenantId,
      patientId,
      templateVersionId: versionId,
      sequence: 2,
      answers: 'sealed',
    });
    return patientId;
  }

  it('counts what a deletion takes', async () => {
    const id = await patientWithHistory('Ionescu');
    const counts = await doctor
      .get(`/api/patients/${id}/history-counts`)
      .expect(200);
    expect(counts.body.data).toEqual({
      appointments: 1,
      photos: 1,
      consents: 2,
      signedConsents: 1,
    });
  });

  it('removes the record, files and history, keeps money and the audit trail', async () => {
    const id = await patientWithHistory('Marin');
    const keep = await patientWithHistory('Stan');
    const [money] = await db
      .insert(moneyEntries)
      .values({ tenantId, kind: 'income', line: 'aesthetic', amountBani: 100 })
      .returning();
    removed.length = 0;

    await doctor.delete(`/api/patients/${id}`).expect(204);

    expect(removed).toEqual([[`${tenantId}/${id}/photo-1`]]);
    await doctor.get(`/api/patients/${id}`).expect(404);
    await doctor.get(`/api/patients/${id}/history-counts`).expect(404);
    const left = async (table: typeof appointments | typeof patientPhotos) =>
      (await db.select().from(table).where(eq(table.patientId, id))).length;
    expect(await left(appointments)).toBe(0);
    expect(await left(patientPhotos)).toBe(0);
    expect(
      await db
        .select()
        .from(consentDocuments)
        .where(eq(consentDocuments.patientId, id)),
    ).toEqual([]);
    expect(await db.select().from(consentSignatures)).toHaveLength(2);
    expect(
      (await doctor.get(`/api/patients/${keep}/history-counts`)).body.data,
    ).toMatchObject({ appointments: 1, photos: 1, consents: 2 });
    expect(
      await db.select().from(moneyEntries).where(eq(moneyEntries.id, money.id)),
    ).toHaveLength(1);
    const history = await new AuditRepository(db).history(
      tenantId,
      'patient',
      id,
    );
    expect(history.map((entry) => entry.action)).toEqual(['create', 'delete']);
  });

  it('keeps everything when the photo files cannot be removed', async () => {
    const id = await patientWithHistory('Dobre');
    failFiles = true;
    const res = await doctor.delete(`/api/patients/${id}`);
    failFiles = false;
    expect(res.status).toBe(500);
    await doctor.get(`/api/patients/${id}`).expect(200);
    await doctor.delete(`/api/patients/${id}`).expect(204);
  });

  it("never deletes or counts another practice's patient", async () => {
    const id = await patientWithHistory('Radu');
    await otherDoctor.delete(`/api/patients/${id}`).expect(404);
    await otherDoctor.get(`/api/patients/${id}/history-counts`).expect(404);
    await doctor.get(`/api/patients/${id}`).expect(200);
    await doctor.delete('/api/patients/not-a-uuid').expect(404);
  });

  it('refuses to leave photo files behind without a bucket', async () => {
    const service = new PatientsService(db, new PatientCrypto(randomBytes(32)));
    const [row] = await db
      .select({ patientId: patientPhotos.patientId })
      .from(patientPhotos)
      .limit(1);
    const actor = { tenantId, userId: doctorId };
    await expect(service.remove(actor, row.patientId)).rejects.toMatchObject({
      status: 503,
      code: 'photos_unavailable',
    });
    const [plain] = await db
      .insert(patients)
      .values({
        id: randomUUID(),
        tenantId,
        number: 999,
        data: 'x',
        search: [],
      })
      .returning();
    await expect(service.remove(actor, plain.id)).resolves.toBe(true);
  });
});
