import {
  AuthService,
  createAuthRouter,
  createRequireUser,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { createCabinetApp } from '@org/cabinet-api-core';
import {
  AuditRepository,
  userSignatures,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { ConsentCrypto } from './consent-crypto';
import { createConsentsRouter } from './http';
import { SignaturesService } from './signatures.service';

type Agent = ReturnType<typeof request.agent>;

/** Accepts a credential equal to a listed, fictional address. */
const google: GoogleVerifier = {
  verify: async (credential) => ({
    email: credential,
    emailVerified: true,
    name: null,
  }),
};

const png = (tail: string) =>
  `data:image/png;base64,iVBORw0KGgoAAAANSUhEUg${tail}==`;

describe('signature routes', () => {
  let db: Db;
  let close: () => Promise<void>;
  let app: ReturnType<typeof createCabinetApp>;
  let doctor: Agent;
  let assistant: Agent;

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
      users: [
        { email: 'doctor@example.com', role: 'owner' },
        { email: 'asistent@example.com', role: 'admin' },
      ],
    });
    const options = { secureCookies: false, googleClientId: 'id' };
    app = createCabinetApp({
      logError: () => undefined,
      mount: (api) => {
        api.use(createAuthRouter(auth, options));
        api.use(
          createConsentsRouter(
            new SignaturesService(db, new ConsentCrypto(randomBytes(32))),
            createRequireUser(auth, options),
          ),
        );
      },
    });
    doctor = await login('doctor@example.com');
    assistant = await login('asistent@example.com');
  });

  afterAll(() => close());

  it('needs a session', async () => {
    expect((await request(app).get('/api/settings/signature')).status).toBe(
      401,
    );
  });

  it('saves, replaces and removes only my own signature', async () => {
    expect((await doctor.get('/api/settings/signature')).body.data).toEqual({
      image: null,
      updatedAt: null,
    });
    await doctor
      .put('/api/settings/signature')
      .send({ image: png('a') })
      .expect(200);
    const replaced = await doctor
      .put('/api/settings/signature')
      .send({ image: png('b') })
      .expect(200);
    expect(replaced.body.data.image).toBe(png('b'));
    expect(typeof replaced.body.data.updatedAt).toBe('string');

    // Stored encrypted, never as the image itself.
    const [row] = await db.select().from(userSignatures);
    expect(row.image.startsWith('v1.')).toBe(true);
    expect(row.image).not.toContain('iVBOR');

    // The assistant, in the same practice, sees only her own (none).
    expect(
      (await assistant.get('/api/settings/signature')).body.data.image,
    ).toBeNull();
    await assistant.delete('/api/settings/signature').expect(204);
    expect((await doctor.get('/api/settings/signature')).body.data.image).toBe(
      png('b'),
    );

    await doctor.delete('/api/settings/signature').expect(204);
    expect(
      (await doctor.get('/api/settings/signature')).body.data.image,
    ).toBeNull();

    const me = (await doctor.get('/api/auth/me')).body.data;
    const history = await new AuditRepository(db).history(
      me.tenantId,
      'signature',
      me.id,
    );
    expect(history.map((entry) => entry.action)).toEqual([
      'update',
      'update',
      'delete',
    ]);
  });

  it('refuses what is not a PNG signature', async () => {
    const bad = await doctor
      .put('/api/settings/signature')
      .send({ image: 'data:text/html;base64,PHA+' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('invalid_signature');
  });
});
