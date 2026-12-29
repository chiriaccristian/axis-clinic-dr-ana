import { HttpError } from '@org/cabinet-api-core';
import { sessions, tenants, users, type Db } from '@org/cabinet-api-data';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { SessionUser } from '@org/cabinet-models';
import type { AllowedUser } from './allowed-users';
import type { GoogleVerifier } from './google-verifier';
import { hashToken, newToken } from './tokens';

export const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export type { SessionUser };

export interface SetupInput {
  /** Name of the practice, used only when it is created. */
  practiceName: string;
  users: AllowedUser[];
}

const userColumns = {
  id: users.id,
  tenantId: users.tenantId,
  role: users.role,
  email: users.email,
  name: users.name,
};

export class AuthService {
  constructor(
    private readonly db: Db,
    private readonly google: GoogleVerifier,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Turns a Google credential into a session, for listed active accounts
   * only. The answer never says whether an address is on the list.
   */
  async loginWithGoogle(
    credential: string,
  ): Promise<{ token: string; user: SessionUser }> {
    const identity = await this.google.verify(credential);
    if (!identity?.emailVerified) {
      throw new HttpError(401, 'invalid_credential', 'Google login failed');
    }
    const [user] = await this.db
      .select(userColumns)
      .from(users)
      .where(
        and(
          eq(users.email, identity.email.toLowerCase()),
          eq(users.status, 'active'),
        ),
      );
    if (!user) {
      throw new HttpError(403, 'not_allowed', 'This account has no access');
    }

    return this.startSession({ ...user, name: user.name ?? identity.name });
  }

  /**
   * Opens a session for an account that has just proved who it is (with
   * Google or a passkey) and notes the login time.
   */
  async startSession(
    user: SessionUser,
  ): Promise<{ token: string; user: SessionUser }> {
    const now = this.now();
    await this.db
      .update(users)
      .set({ lastLoginAt: now, name: user.name })
      .where(eq(users.id, user.id));
    const token = newToken();
    await this.db.insert(sessions).values({
      tokenHash: hashToken(token),
      userId: user.id,
      expiresAt: new Date(now.getTime() + SESSION_MAX_AGE_MS),
    });
    return { token, user };
  }

  /** The user of a live session, or null. */
  async authenticate(token: string): Promise<SessionUser | null> {
    const [user] = await this.db
      .select(userColumns)
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, hashToken(token)),
          gt(sessions.expiresAt, this.now()),
          eq(users.status, 'active'),
        ),
      );
    return user ?? null;
  }

  async logout(token: string): Promise<void> {
    await this.db
      .delete(sessions)
      .where(eq(sessions.tokenHash, hashToken(token)));
  }

  /**
   * Creates the practice on the first start and adds the listed accounts
   * that are missing. Existing accounts keep their role and status.
   */
  async ensureSetup(input: SetupInput): Promise<string> {
    const [existing] = await this.db
      .select({ id: tenants.id })
      .from(tenants)
      .orderBy(asc(tenants.createdAt))
      .limit(1);
    const tenantId =
      existing?.id ??
      (
        await this.db
          .insert(tenants)
          .values({ name: input.practiceName })
          .returning({ id: tenants.id })
      )[0].id;
    for (const user of input.users) {
      await this.db
        .insert(users)
        .values({ tenantId, email: user.email, role: user.role })
        .onConflictDoNothing({ target: users.email });
    }
    return tenantId;
  }
}
