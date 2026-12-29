import { createCabinetApp } from '@org/cabinet-api-core';
import type { Db } from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import request from 'supertest';
import { AuthService } from './auth.service';
import { ADMIN, fakeGoogle, identities, OWNER } from './fake-google';
import {
  createAuthRouter,
  createRequireUser,
  currentUser,
  rateLimit,
  sessionCookieName,
} from './http';

describe('auth routes', () => {
  let db: Db;
  let close: () => Promise<void>;
  let auth: AuthService;

  function app(secureCookies = false) {
    return createCabinetApp({
      logError: () => undefined,
      mount: (api) => {
        api.use(
          createAuthRouter(auth, {
            secureCookies,
            googleClientId: 'client-id',
          }),
        );
        api.get(
          '/private',
          createRequireUser(auth, { secureCookies }),
          (req, res) => {
            res.json({ data: currentUser(res).email });
          },
        );
        api.get('/broken', (req, res) => {
          currentUser(res);
        });
      },
    });
  }

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    auth = new AuthService(db, fakeGoogle(identities));
    await auth.ensureSetup({
      practiceName: 'Cabinet Test',
      users: [
        { email: OWNER, role: 'owner' },
        { email: ADMIN, role: 'admin' },
      ],
    });
  });

  afterAll(() => close());

  it('logs in with Google, keeps the session in a strict httpOnly cookie, then logs out', async () => {
    const agent = request.agent(app());

    const login = await agent
      .post('/api/auth/google')
      .send({ credential: 'owner-token' });
    expect(login.status).toBe(200);
    expect(login.body.data).toMatchObject({ email: OWNER, role: 'owner' });
    const cookie = String(login.headers['set-cookie']);
    expect(cookie).toContain('cabinet_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');

    const me = await agent.get('/api/auth/me');
    expect(me.body.data.email).toBe(OWNER);
    expect((await agent.get('/api/private')).body.data).toBe(OWNER);

    expect((await agent.post('/api/auth/logout')).status).toBe(204);
    const after = await agent.get('/api/auth/me');
    expect(after.status).toBe(401);
    expect(after.body.error.code).toBe('unauthenticated');
  });

  it('gives the login page the Google client ID without a session', async () => {
    const res = await request(app()).get('/api/auth/config');
    expect(res.body).toEqual({
      data: { googleClientId: 'client-id', passkeys: false },
    });
  });

  it('uses a __Host- secure cookie over HTTPS', async () => {
    const login = await request(app(true))
      .post('/api/auth/google')
      .send({ credential: 'admin-token' });

    const cookie = String(login.headers['set-cookie']);
    expect(cookie).toContain(`${sessionCookieName(true)}=`);
    expect(cookie).toContain('Secure');
  });

  it('answers 403 for a Google account that is not listed', async () => {
    const res = await request(app())
      .post('/api/auth/google')
      .send({ credential: 'stranger-token' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('not_allowed');
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it.each([{}, { credential: 42 }, { credential: 'x'.repeat(5000) }])(
    'refuses a malformed credential %#',
    async (body) => {
      const res = await request(app()).post('/api/auth/google').send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('invalid_credential');
    },
  );

  it('refuses private routes without or with an unknown session', async () => {
    expect((await request(app()).get('/api/private')).status).toBe(401);
    const res = await request(app())
      .get('/api/private')
      .set('Cookie', 'other=1; cabinet_session=unknown');
    expect(res.status).toBe(401);
  });

  it('logs out without a session as well', async () => {
    expect((await request(app()).post('/api/auth/logout')).status).toBe(204);
  });

  it('fails loudly when a route reads the user without the guard', async () => {
    expect((await request(app()).get('/api/broken')).status).toBe(500);
  });

  it('passes database errors of the guard to the error handler', async () => {
    const broken = new AuthService(db, fakeGoogle(identities));
    broken.authenticate = async () => {
      throw new Error('database down');
    };
    const res = await request(
      createCabinetApp({
        logError: () => undefined,
        mount: (api) => {
          api.get(
            '/private',
            createRequireUser(broken, { secureCookies: false }),
            (req, res) => {
              res.end();
            },
          );
        },
      }),
    )
      .get('/api/private')
      .set('Cookie', 'cabinet_session=token');
    expect(res.status).toBe(500);
  });
});

describe('rateLimit', () => {
  it('allows up to the limit per window, then answers 429', async () => {
    let now = 0;
    const app = createCabinetApp({
      mount: (api) => {
        api.get(
          '/limited',
          rateLimit(2, 1000, () => now),
          (req, res) => {
            res.end();
          },
        );
      },
    });

    expect((await request(app).get('/api/limited')).status).toBe(200);
    expect((await request(app).get('/api/limited')).status).toBe(200);
    const blocked = await request(app).get('/api/limited');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('too_many_requests');

    now = 1000;
    expect((await request(app).get('/api/limited')).status).toBe(200);
  });

  it('forgets old clients when it tracks too many', async () => {
    const limiter = rateLimit(1, 1000, () => 0);
    const next = vi.fn();
    for (let i = 0; i <= 10_000; i += 1) {
      limiter(
        { ip: `10.0.${Math.floor(i / 256)}.${i % 256}` } as never,
        {} as never,
        next,
      );
    }
    limiter({ ip: undefined } as never, {} as never, next);
    expect(next).toHaveBeenCalledTimes(10_002);
  });
});
