import { createCabinetApp } from '@org/cabinet-api-core';
import {
  AuditRepository,
  users,
  webauthnChallenges,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { AuthService } from './auth.service';
import { FakeAuthenticator } from './fake-authenticator';
import { ADMIN, fakeGoogle, identities, OWNER } from './fake-google';
import { createAuthRouter } from './http';
import {
  CHALLENGE_TTL_MS,
  PasskeysService,
  readPasskeyConfig,
} from './passkeys.service';

const ORIGIN = 'https://cabinet.example.com';
const RP_ID = 'cabinet.example.com';

describe('readPasskeyConfig', () => {
  it('is off without an address', () => {
    expect(readPasskeyConfig(undefined, 'Cabinet')).toBeNull();
    expect(readPasskeyConfig('  ', 'Cabinet')).toBeNull();
  });

  it('takes the origin and host of the app address', () => {
    expect(readPasskeyConfig('https://cabinet.example.com/', 'C')).toEqual({
      origin: ORIGIN,
      rpId: RP_ID,
      rpName: 'C',
    });
    expect(readPasskeyConfig('http://localhost:4500', 'C')).toEqual({
      origin: 'http://localhost:4500',
      rpId: 'localhost',
      rpName: 'C',
    });
  });

  it('refuses a malformed or plain-HTTP address', () => {
    expect(() => readPasskeyConfig('cabinet', 'C')).toThrow(/URL/);
    expect(() => readPasskeyConfig('http://cabinet.example.com', 'C')).toThrow(
      /https/,
    );
  });
});

describe('passkey routes', () => {
  let db: Db;
  let close: () => Promise<void>;
  let auth: AuthService;
  let passkeys: PasskeysService;
  let clock: Date;

  function app() {
    return createCabinetApp({
      logError: () => undefined,
      mount: (api) =>
        api.use(
          createAuthRouter(auth, {
            secureCookies: false,
            googleClientId: 'client-id',
            passkeys,
          }),
        ),
    });
  }

  async function loggedIn(token = 'owner-token') {
    const agent = request.agent(app());
    await agent.post('/api/auth/google').send({ credential: token });
    return agent;
  }

  /** Adds a device for the agent's user and returns it. */
  async function addDevice(
    agent: ReturnType<typeof request.agent>,
    name = 'Telefon',
  ) {
    const device = new FakeAuthenticator(ORIGIN, RP_ID);
    const options = await agent.post('/api/auth/passkeys/register/options');
    const res = await agent
      .post('/api/auth/passkeys')
      .send({ response: device.register(options.body.data), name });
    expect(res.status).toBe(201);
    return { device, info: res.body.data };
  }

  async function loginWith(
    device: FakeAuthenticator,
    ceremony?: Parameters<FakeAuthenticator['authenticate']>[1],
  ) {
    const agent = request.agent(app());
    const options = await agent.post('/api/auth/passkeys/login/options');
    const res = await agent
      .post('/api/auth/passkeys/login')
      .send({ response: device.authenticate(options.body.data, ceremony) });
    return { agent, res };
  }

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    clock = new Date('2026-12-29T08:00:00Z');
    auth = new AuthService(db, fakeGoogle(identities), () => clock);
    await auth.ensureSetup({
      practiceName: 'Cabinet Test',
      users: [
        { email: OWNER, role: 'owner' },
        { email: ADMIN, role: 'admin' },
      ],
    });
    passkeys = new PasskeysService(
      db,
      auth,
      { origin: ORIGIN, rpId: RP_ID, rpName: 'Cabinet Test' },
      () => clock,
    );
  });

  afterAll(() => close());

  it('says passkeys are on in the public config', async () => {
    const res = await request(app()).get('/api/auth/config');
    expect(res.body.data.passkeys).toBe(true);
  });

  it('adds a device after a Google login, then logs in with it alone', async () => {
    const agent = await loggedIn();
    const options = await agent.post('/api/auth/passkeys/register/options');
    expect(options.status).toBe(200);
    expect(options.body.data).toMatchObject({
      rp: { id: RP_ID, name: 'Cabinet Test' },
      user: { name: OWNER },
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
    });
    const device = new FakeAuthenticator(ORIGIN, RP_ID);
    const added = await agent
      .post('/api/auth/passkeys')
      .send({
        response: device.register(options.body.data),
        name: ' Tabletă ',
      });
    expect(added.status).toBe(201);
    expect(added.body.data).toMatchObject({
      name: 'Tabletă',
      lastUsedAt: null,
    });

    const { agent: fresh, res } = await loginWith(device);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ email: OWNER, role: 'owner' });
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toContain('cabinet_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect((await fresh.get('/api/auth/me')).body.data.email).toBe(OWNER);

    const list = await fresh.get('/api/auth/passkeys');
    const mine = list.body.data.find(
      (p: { id: string }) => p.id === added.body.data.id,
    );
    expect(mine.lastUsedAt).toBe(clock.toISOString());

    const [audit] = await new AuditRepository(db).history(
      res.body.data.tenantId,
      'passkey',
      mine.id,
    );
    expect(audit).toMatchObject({
      action: 'create',
      actorId: res.body.data.id,
    });
  });

  it('needs a login to add, list or remove a device', async () => {
    const anon = request(app());
    expect(
      (await anon.post('/api/auth/passkeys/register/options')).status,
    ).toBe(401);
    expect((await anon.post('/api/auth/passkeys').send({})).status).toBe(401);
    expect((await anon.get('/api/auth/passkeys')).status).toBe(401);
    expect(
      (
        await anon.delete(
          '/api/auth/passkeys/00000000-0000-4000-8000-000000000000',
        )
      ).status,
    ).toBe(401);
  });

  it('refuses a bad name or a malformed answer', async () => {
    const agent = await loggedIn();
    const noName = await agent.post('/api/auth/passkeys').send({ name: ' ' });
    expect(noName.body.error.code).toBe('invalid_name');
    for (const response of [undefined, {}, { id: 'x', type: 'other' }]) {
      const res = await agent
        .post('/api/auth/passkeys')
        .send({ response, name: 'Telefon' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('invalid_credential');
    }
    const login = await request(app())
      .post('/api/auth/passkeys/login')
      .send({ response: { id: 'x', type: 'public-key', response: null } });
    expect(login.status).toBe(400);
  });

  it('uses each challenge once, only for its own user, and only while fresh', async () => {
    const owner = await loggedIn();
    const admin = await loggedIn('admin-token');
    const device = new FakeAuthenticator(ORIGIN, RP_ID);

    // A challenge given to the owner cannot add a device for the admin.
    const ownerOptions = await owner.post(
      '/api/auth/passkeys/register/options',
    );
    const stolen = await admin
      .post('/api/auth/passkeys')
      .send({ response: device.register(ownerOptions.body.data), name: 'X' });
    expect(stolen.status).toBe(401);
    expect(stolen.body.error.code).toBe('passkey_failed');

    // Replaying a spent challenge fails.
    const options = await owner.post('/api/auth/passkeys/register/options');
    const answer = device.register(options.body.data);
    expect(
      (
        await owner
          .post('/api/auth/passkeys')
          .send({ response: answer, name: 'A' })
      ).status,
    ).toBe(201);
    const again = await owner
      .post('/api/auth/passkeys')
      .send({ response: answer, name: 'A' });
    expect(again.body.error.code).toBe('passkey_failed');

    // An expired challenge fails, and is cleaned up at the next one.
    const late = await owner.post('/api/auth/passkeys/register/options');
    const lateAnswer = new FakeAuthenticator(ORIGIN, RP_ID).register(
      late.body.data,
    );
    const saved = clock;
    clock = new Date(saved.getTime() + CHALLENGE_TTL_MS + 1000);
    try {
      const res = await owner
        .post('/api/auth/passkeys')
        .send({ response: lateAnswer, name: 'B' });
      expect(res.body.error.code).toBe('passkey_failed');
      await owner.post('/api/auth/passkeys/register/options');
      const left = await db
        .select()
        .from(webauthnChallenges)
        .where(eq(webauthnChallenges.challenge, late.body.data.challenge));
      expect(left).toEqual([]);
    } finally {
      clock = saved;
    }
  });

  it('refuses a device that answers for another address or skips the fingerprint', async () => {
    const agent = await loggedIn();
    for (const ceremony of [
      { origin: 'https://evil.example.com' },
      { rpId: 'evil.example.com' },
      { userVerified: false },
    ]) {
      const options = await agent.post('/api/auth/passkeys/register/options');
      const res = await agent.post('/api/auth/passkeys').send({
        response: new FakeAuthenticator(ORIGIN, RP_ID).register(
          options.body.data,
          ceremony,
        ),
        name: 'Telefon',
      });
      expect(res.body.error.code).toBe('passkey_failed');
    }

    const { device } = await addDevice(agent);
    for (const ceremony of [
      { origin: 'https://evil.example.com' },
      { userVerified: false },
    ]) {
      const { res } = await loginWith(device, ceremony);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('passkey_failed');
    }
  });

  it('refuses the same device twice, and lists it in excludeCredentials', async () => {
    const agent = await loggedIn();
    const { device } = await addDevice(agent);
    const options = await agent.post('/api/auth/passkeys/register/options');
    expect(
      options.body.data.excludeCredentials.map((c: { id: string }) => c.id),
    ).toContain(device.id);
    const res = await agent
      .post('/api/auth/passkeys')
      .send({ response: device.register(options.body.data), name: 'Dublu' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('passkey_exists');
  });

  it('refuses an unknown device, a wrong user handle and a reused login challenge', async () => {
    const stranger = new FakeAuthenticator(ORIGIN, RP_ID);
    stranger.register({
      challenge: 'x',
      rp: { name: 'x' },
      user: { id: 'eA', name: 'x', displayName: 'x' },
      pubKeyCredParams: [],
    });
    expect((await loginWith(stranger)).res.status).toBe(401);

    const agent = await loggedIn();
    const { device } = await addDevice(agent);
    const options = await request(app()).post(
      '/api/auth/passkeys/login/options',
    );
    const answer = device.authenticate(options.body.data);
    const forged = {
      ...answer,
      response: { ...answer.response, userHandle: 'b3RoZXI' },
    };
    expect(
      (
        await request(app())
          .post('/api/auth/passkeys/login')
          .send({ response: forged })
      ).status,
    ).toBe(401);
    expect(
      (
        await request(app())
          .post('/api/auth/passkeys/login')
          .send({ response: answer })
      ).status,
    ).toBe(200);
    const replay = await request(app())
      .post('/api/auth/passkeys/login')
      .send({ response: answer });
    expect(replay.body.error.code).toBe('passkey_failed');
  });

  it('refuses a cloned device whose counter goes back', async () => {
    const agent = await loggedIn();
    const { device } = await addDevice(agent);
    expect((await loginWith(device)).res.status).toBe(200);
    device.counter = 0;
    expect((await loginWith(device)).res.status).toBe(401);
  });

  it('lets no disabled account in, even with its device', async () => {
    const agent = await loggedIn('admin-token');
    const { device } = await addDevice(agent);
    await db
      .update(users)
      .set({ status: 'disabled' })
      .where(eq(users.email, ADMIN));
    try {
      expect((await loginWith(device)).res.status).toBe(401);
    } finally {
      await db
        .update(users)
        .set({ status: 'active' })
        .where(eq(users.email, ADMIN));
    }
  });

  it('lists and removes only the own devices', async () => {
    const owner = await loggedIn();
    const admin = await loggedIn('admin-token');
    const { device, info } = await addDevice(admin, 'Laptop');

    const ownerList = await owner.get('/api/auth/passkeys');
    expect(ownerList.body.data.map((p: { id: string }) => p.id)).not.toContain(
      info.id,
    );
    expect((await owner.delete(`/api/auth/passkeys/${info.id}`)).status).toBe(
      404,
    );
    expect((await admin.delete('/api/auth/passkeys/not-a-uuid')).status).toBe(
      404,
    );

    expect((await admin.delete(`/api/auth/passkeys/${info.id}`)).status).toBe(
      204,
    );
    const adminList = await admin.get('/api/auth/passkeys');
    expect(adminList.body.data.map((p: { id: string }) => p.id)).not.toContain(
      info.id,
    );
    expect((await loginWith(device)).res.status).toBe(401);
    const me = await admin.get('/api/auth/me');
    const trail = await new AuditRepository(db).history(
      me.body.data.tenantId,
      'passkey',
      info.id,
    );
    expect(trail.map((entry) => entry.action)).toEqual(['create', 'delete']);
  });

  it('turns verifier errors into a plain refusal', async () => {
    const agent = await loggedIn();
    const options = await agent.post('/api/auth/passkeys/register/options');
    const answer = new FakeAuthenticator(ORIGIN, RP_ID).register(
      options.body.data,
    );
    const broken = {
      ...answer,
      response: { ...answer.response, attestationObject: 'AAAA' },
    };
    const res = await agent
      .post('/api/auth/passkeys')
      .send({ response: broken, name: 'Telefon' });
    expect(res.status).toBe(401);
  });
});
