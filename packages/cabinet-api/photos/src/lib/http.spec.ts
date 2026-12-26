import {
  AuthService,
  createAuthRouter,
  createRequireUser,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { createCabinetApp } from '@org/cabinet-api-core';
import {
  AuditRepository,
  patientPhotos,
  tenants,
  users,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import { PatientCrypto, PatientsService } from '@org/cabinet-api-patients';
import { MAX_PHOTOS_PER_PATIENT } from '@org/cabinet-models';
import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { createPhotosRouter } from './http';
import type { PhotoStorage, StoredPhoto } from './photo-storage';
import { PhotosService } from './photos.service';

type Agent = ReturnType<typeof request.agent>;

const google: GoogleVerifier = {
  verify: async (credential) => ({
    email: credential,
    emailVerified: true,
    name: null,
  }),
};

/** A bucket in memory: what the browser "uploaded" per path. */
class FakeStorage implements PhotoStorage {
  readonly objects = new Map<string, StoredPhoto>();
  readonly removed: string[] = [];
  async uploadUrl(path: string, contentType: string) {
    return `https://upload.test/${path}?type=${contentType}`;
  }
  async viewUrl(path: string) {
    return `https://view.test/${path}`;
  }
  async stat(path: string) {
    return this.objects.get(path) ?? null;
  }
  async remove(path: string) {
    this.objects.delete(path);
    this.removed.push(path);
  }
}

const person = {
  lastName: 'Popescu',
  firstName: 'Ioana',
  phone: null,
  email: null,
  birthDate: null,
  address: null,
  allergies: null,
  medicalNotes: null,
};

describe('photo routes', () => {
  let db: Db;
  let close: () => Promise<void>;
  let app: ReturnType<typeof createCabinetApp>;
  let doctor: Agent;
  let otherDoctor: Agent;
  let tenantId: string;
  let withConsent: string;
  let withoutConsent: string;
  const storage = new FakeStorage();

  async function login(email: string): Promise<Agent> {
    const agent = request.agent(app);
    await agent
      .post('/api/auth/google')
      .send({ credential: email })
      .expect(200);
    return agent;
  }

  /** Request, "upload" as the browser would, confirm. */
  async function upload(patientId: string, sizeBytes = 2000) {
    const asked = await doctor
      .post(`/api/patients/${patientId}/photos`)
      .send({ contentType: 'image/jpeg', sizeBytes })
      .expect(201);
    const path = new URL(asked.body.data.uploadUrl).pathname.slice(1);
    storage.objects.set(path, { sizeBytes, contentType: 'image/jpeg' });
    return { id: asked.body.data.id as string, path };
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
        api.use(
          createPhotosRouter(
            new PhotosService(db, patients, storage),
            requireUser,
          ),
        );
      },
    });
    doctor = await login('doctor@example.com');
    otherDoctor = await login('alt@example.com');
    const me = (await doctor.get('/api/auth/me')).body.data;
    tenantId = me.tenantId;
    const actor = { tenantId, userId: me.id };
    withConsent = (
      await patients.create(actor, { ...person, photoConsentOn: '2026-12-01' })
    ).id;
    withoutConsent = (
      await patients.create(actor, { ...person, photoConsentOn: null })
    ).id;
  });

  afterAll(() => close());

  it('needs a session', async () => {
    await request(app).get(`/api/patients/${withConsent}/photos`).expect(401);
  });

  it('uploads with a signed link, under ids only, and audits', async () => {
    const asked = await doctor
      .post(`/api/patients/${withConsent}/photos`)
      .send({ contentType: 'image/jpeg', sizeBytes: 5000 })
      .expect(201);
    const { id, uploadUrl } = asked.body.data;
    expect(uploadUrl).toBe(
      `https://upload.test/${tenantId}/${withConsent}/${id}.jpg?type=image/jpeg`,
    );
    // Not listed until the upload is confirmed.
    expect(
      (await doctor.get(`/api/patients/${withConsent}/photos`)).body.data,
    ).toEqual([]);
    const missing = await doctor
      .post(`/api/patients/${withConsent}/photos/${id}/confirm`)
      .expect(400);
    expect(missing.body.error.code).toBe('upload_missing');

    storage.objects.set(`${tenantId}/${withConsent}/${id}.jpg`, {
      sizeBytes: 4800,
      contentType: 'image/jpeg',
    });
    const confirmed = await doctor
      .post(`/api/patients/${withConsent}/photos/${id}/confirm`)
      .expect(200);
    expect(confirmed.body.data).toEqual({
      id,
      contentType: 'image/jpeg',
      sizeBytes: 4800,
      takenAt: expect.any(String),
      url: `https://view.test/${tenantId}/${withConsent}/${id}.jpg`,
    });
    // Confirming twice is harmless.
    await doctor
      .post(`/api/patients/${withConsent}/photos/${id}/confirm`)
      .expect(200);

    const list = await doctor
      .get(`/api/patients/${withConsent}/photos`)
      .expect(200);
    expect(list.body.data.map((p: { id: string }) => p.id)).toEqual([id]);
    const history = await new AuditRepository(db).history(
      tenantId,
      'photo',
      id,
    );
    expect(history.map((h) => h.action)).toEqual(['create', 'read']);
  });

  it('refuses photos without the paper consent', async () => {
    const refused = await doctor
      .post(`/api/patients/${withoutConsent}/photos`)
      .send({ contentType: 'image/jpeg', sizeBytes: 100 })
      .expect(409);
    expect(refused.body.error.code).toBe('photo_consent_missing');
  });

  it('refuses a bad request and a file that does not match it', async () => {
    const bad = await doctor
      .post(`/api/patients/${withConsent}/photos`)
      .send({ contentType: 'application/pdf', sizeBytes: 100 })
      .expect(400);
    expect(bad.body.error.code).toBe('invalid_photo_type');

    const { id, path } = await upload(withConsent, 1000);
    storage.objects.set(path, { sizeBytes: 9999, contentType: 'image/jpeg' });
    const invalid = await doctor
      .post(`/api/patients/${withConsent}/photos/${id}/confirm`)
      .expect(400);
    expect(invalid.body.error.code).toBe('upload_invalid');
    expect(storage.objects.has(path)).toBe(false);
    await doctor
      .post(`/api/patients/${withConsent}/photos/${id}/confirm`)
      .expect(404);
  });

  it('deletes a photo with its file', async () => {
    const { id, path } = await upload(withConsent);
    await doctor
      .post(`/api/patients/${withConsent}/photos/${id}/confirm`)
      .expect(200);
    await doctor
      .delete(`/api/patients/${withConsent}/photos/${id}`)
      .expect(204);
    expect(storage.removed).toContain(path);
    await doctor
      .delete(`/api/patients/${withConsent}/photos/${id}`)
      .expect(404);
    const history = await new AuditRepository(db).history(
      tenantId,
      'photo',
      id,
    );
    expect(history.map((h) => h.action)).toEqual(['create', 'delete']);
  });

  it('keeps each practice to its own patients and photos', async () => {
    const { id } = await upload(withConsent);
    await otherDoctor.get(`/api/patients/${withConsent}/photos`).expect(404);
    await otherDoctor
      .post(`/api/patients/${withConsent}/photos`)
      .send({ contentType: 'image/jpeg', sizeBytes: 100 })
      .expect(404);
    await otherDoctor
      .post(`/api/patients/${withConsent}/photos/${id}/confirm`)
      .expect(404);
    await otherDoctor
      .delete(`/api/patients/${withConsent}/photos/${id}`)
      .expect(404);
    await doctor.get('/api/patients/not-a-uuid/photos').expect(404);
    await doctor
      .delete(`/api/patients/${withConsent}/photos/not-a-uuid`)
      .expect(404);
  });

  it(`stops at ${MAX_PHOTOS_PER_PATIENT} photos per patient`, async () => {
    const [{ count: existing }] = await db
      .select({ count: patientPhotos.id })
      .from(patientPhotos)
      .limit(1);
    expect(existing).toBeTruthy();
    const rows = Array.from({ length: MAX_PHOTOS_PER_PATIENT }, () => ({
      id: randomUUID(),
      tenantId,
      patientId: withConsent,
      objectPath: 'x',
      contentType: 'image/jpeg',
      sizeBytes: 1,
    }));
    await db.insert(patientPhotos).values(rows);
    const full = await doctor
      .post(`/api/patients/${withConsent}/photos`)
      .send({ contentType: 'image/png', sizeBytes: 100 })
      .expect(409);
    expect(full.body.error.code).toBe('too_many_photos');
  });

  it('answers 503 when no bucket is configured', async () => {
    const auth = new AuthService(db, google);
    const options = { secureCookies: false, googleClientId: 'id' };
    const bare = createCabinetApp({
      logError: () => undefined,
      mount: (api) => {
        api.use(createAuthRouter(auth, options));
        api.use(createPhotosRouter(null, createRequireUser(auth, options)));
      },
    });
    const agent = request.agent(bare);
    await agent
      .post('/api/auth/google')
      .send({ credential: 'doctor@example.com' })
      .expect(200);
    const off = await agent
      .get(`/api/patients/${withConsent}/photos`)
      .expect(503);
    expect(off.body.error.code).toBe('photos_unavailable');
  });
});
