import { HttpError } from '@org/cabinet-api-core';
import { sessions, tenants, users, type Db } from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import { eq } from 'drizzle-orm';
import { AuthService, SESSION_MAX_AGE_MS } from './auth.service';
import { ADMIN, fakeGoogle, identities, OWNER } from './fake-google';

describe('AuthService', () => {
  let db: Db;
  let close: () => Promise<void>;
  let now: Date;
  let auth: AuthService;
  let tenantId: string;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    now = new Date('2026-12-22T10:00:00Z');
    auth = new AuthService(db, fakeGoogle(identities), () => now);
    tenantId = await auth.ensureSetup({
      practiceName: 'Cabinet Test',
      users: [
        { email: OWNER, role: 'owner' },
        { email: ADMIN, role: 'admin' },
      ],
    });
  });

  afterAll(() => close());

  describe('ensureSetup', () => {
    it('creates the practice once and adds only missing accounts', async () => {
      await db
        .update(users)
        .set({ status: 'disabled' })
        .where(eq(users.email, ADMIN));

      const again = await auth.ensureSetup({
        practiceName: 'Alt nume',
        users: [
          { email: ADMIN, role: 'owner' },
          { email: 'nou@example.com', role: 'admin' },
        ],
      });

      expect(again).toBe(tenantId);
      expect(await db.select().from(tenants)).toHaveLength(1);
      const [admin] = await db
        .select()
        .from(users)
        .where(eq(users.email, ADMIN));
      expect(admin).toMatchObject({ role: 'admin', status: 'disabled' });
      await db
        .update(users)
        .set({ status: 'active' })
        .where(eq(users.email, ADMIN));
    });
  });

  describe('loginWithGoogle', () => {
    it('opens a 12-hour session for a listed account', async () => {
      const { token, user } = await auth.loginWithGoogle('owner-token');

      expect(user).toMatchObject({
        tenantId,
        role: 'owner',
        email: OWNER,
        name: 'Dr. Test',
      });
      const [row] = await db.select().from(sessions);
      expect(row.tokenHash).not.toBe(token);
      expect(row.expiresAt.getTime() - now.getTime()).toBe(SESSION_MAX_AGE_MS);
      const [stored] = await db
        .select()
        .from(users)
        .where(eq(users.email, OWNER));
      expect(stored.lastLoginAt).toEqual(now);
    });

    it('keeps a stored name and leaves it empty when Google has none', async () => {
      const { user } = await auth.loginWithGoogle('admin-token');
      expect(user.name).toBeNull();
    });

    it.each(['unverified-token', 'forged-token'])(
      'refuses %s as an invalid credential',
      async (credential) => {
        await expect(auth.loginWithGoogle(credential)).rejects.toMatchObject({
          status: 401,
          code: 'invalid_credential',
        });
      },
    );

    it('refuses a Google account that is not on the list', async () => {
      const failure = auth.loginWithGoogle('stranger-token');
      await expect(failure).rejects.toBeInstanceOf(HttpError);
      await expect(failure).rejects.toMatchObject({
        status: 403,
        code: 'not_allowed',
      });
    });

    it('refuses a disabled account', async () => {
      await db
        .update(users)
        .set({ status: 'disabled' })
        .where(eq(users.email, ADMIN));
      await expect(auth.loginWithGoogle('admin-token')).rejects.toMatchObject({
        code: 'not_allowed',
      });
      await db
        .update(users)
        .set({ status: 'active' })
        .where(eq(users.email, ADMIN));
    });
  });

  describe('authenticate and logout', () => {
    it('finds the user of a live session until logout', async () => {
      const { token } = await auth.loginWithGoogle('owner-token');

      expect(await auth.authenticate(token)).toMatchObject({ email: OWNER });
      await auth.logout(token);
      expect(await auth.authenticate(token)).toBeNull();
    });

    it('ends a session after 12 hours', async () => {
      const { token } = await auth.loginWithGoogle('owner-token');
      const later = new AuthService(
        db,
        fakeGoogle(identities),
        () => new Date(now.getTime() + SESSION_MAX_AGE_MS + 1),
      );

      expect(await later.authenticate(token)).toBeNull();
    });

    it('ends the sessions of a disabled account', async () => {
      const { token } = await auth.loginWithGoogle('admin-token');
      await db
        .update(users)
        .set({ status: 'disabled' })
        .where(eq(users.email, ADMIN));

      expect(await auth.authenticate(token)).toBeNull();
      await db
        .update(users)
        .set({ status: 'active' })
        .where(eq(users.email, ADMIN));
    });

    it('uses the real clock by default', async () => {
      const realClock = new AuthService(db, fakeGoogle(identities));
      expect(await realClock.authenticate('unknown')).toBeNull();
    });
  });
});
