import {
  auditLog,
  doctors,
  invitations,
  mediaFiles,
  NotFoundError,
  services,
  sessions,
  tenants,
  users,
  ValidationError,
  works,
  workTechnicians,
  type Db,
} from '@org/api-data';
import { USERNAME_PATTERN, type SessionUser } from '@org/models';
import { and, asc, eq, gt, inArray, isNull, ne, sql } from 'drizzle-orm';
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from './password';
import { hashToken, newToken } from './tokens';

export type Role = (typeof users.$inferSelect)['role'];

// The logged-in user is attached to each authenticated request; its shape is
// shared with the CRM app.
export type { SessionUser };

export class InvalidCredentialsError extends Error {
  constructor() {
    super('invalid_credentials');
    this.name = 'InvalidCredentialsError';
  }
}

export class ForbiddenError extends Error {
  constructor() {
    super('forbidden');
    this.name = 'ForbiddenError';
  }
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Verified when the username does not exist, so both paths take similar time.
const DUMMY_HASH = hashPassword('not-a-real-password');

export class AuthService {
  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async login(
    username: string,
    password: string,
  ): Promise<{ token: string; user: SessionUser }> {
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.username, username.trim().toLowerCase()));

    if (!user) {
      await verifyPassword(password, await DUMMY_HASH);
      throw new InvalidCredentialsError();
    }
    const now = this.now();
    if (
      user.status !== 'active' ||
      (user.lockedUntil && user.lockedUntil > now)
    ) {
      throw new InvalidCredentialsError();
    }
    if (!(await verifyPassword(password, user.passwordHash))) {
      const failed = user.failedLogins + 1;
      await this.db
        .update(users)
        .set(
          failed >= MAX_FAILED_LOGINS
            ? {
                failedLogins: 0,
                lockedUntil: new Date(now.getTime() + LOCK_MS),
              }
            : { failedLogins: failed },
        )
        .where(eq(users.id, user.id));
      throw new InvalidCredentialsError();
    }

    await this.db
      .update(users)
      .set({ failedLogins: 0, lockedUntil: null, lastLoginAt: now })
      .where(eq(users.id, user.id));
    return {
      token: await this.createSession(user.id),
      user: toSessionUser(user, await this.tenantName(user.tenantId)),
    };
  }

  /** Resolves a session cookie to its user, or null if invalid or expired. */
  async authenticate(token: string): Promise<SessionUser | null> {
    const [row] = await this.db
      .select({ user: users, tenantName: tenants.name })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .leftJoin(tenants, eq(users.tenantId, tenants.id))
      .where(
        and(
          eq(sessions.tokenHash, hashToken(token)),
          gt(sessions.expiresAt, this.now()),
          eq(users.status, 'active'),
        ),
      );
    return row ? toSessionUser(row.user, row.tenantName) : null;
  }

  async logout(token: string): Promise<void> {
    await this.db
      .delete(sessions)
      .where(eq(sessions.tokenHash, hashToken(token)));
  }

  /**
   * Super admins invite anyone (managers and technicians into a given laboratory);
   * managers invite managers and technicians into their own laboratory.
   */
  async createInvitation(
    actor: SessionUser,
    input: { email: string; role: Role; tenantId?: string | null },
  ): Promise<{
    token: string;
    invitationId: string;
    tenantName: string | null;
  }> {
    const email = normalizeEmail(input.email);
    let tenantId: string | null;
    if (actor.role === 'super_admin') {
      tenantId = input.role === 'super_admin' ? null : (input.tenantId ?? null);
      if (input.role !== 'super_admin' && !tenantId) {
        throw new ValidationError('tenant_required');
      }
    } else if (actor.role === 'manager' && input.role !== 'super_admin') {
      tenantId = actor.tenantId;
    } else {
      throw new ForbiddenError();
    }
    let tenantName: string | null = null;
    if (tenantId) {
      const [tenant] = await this.db
        .select({ id: tenants.id, name: tenants.name })
        .from(tenants)
        .where(eq(tenants.id, tenantId));
      if (!tenant) throw new NotFoundError('tenant');
      tenantName = tenant.name;
    }
    await this.assertEmailFree(email);

    const token = newToken();
    const [row] = await this.db
      .insert(invitations)
      .values({
        tokenHash: hashToken(token),
        tenantId,
        role: input.role,
        email,
        invitedBy: actor.id,
        expiresAt: new Date(this.now().getTime() + INVITATION_TTL_MS),
      })
      .returning({ id: invitations.id });
    return { token, invitationId: row.id, tenantName };
  }

  /** Creates the account from an invitation and logs the new user in. */
  async acceptInvitation(input: {
    token: string;
    username: string;
    password: string;
  }): Promise<{ token: string; user: SessionUser }> {
    const username = input.username.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(username))
      throw new ValidationError('invalid_username');
    assertPasswordStrength(input.password);
    const passwordHash = await hashPassword(input.password);

    const user = await this.db.transaction(async (tx) => {
      // Marking the invitation used first makes a second, parallel accept fail.
      const [invitation] = await tx
        .update(invitations)
        .set({ acceptedAt: this.now() })
        .where(
          and(
            eq(invitations.tokenHash, hashToken(input.token)),
            isNull(invitations.acceptedAt),
            gt(invitations.expiresAt, this.now()),
          ),
        )
        .returning();
      if (!invitation) throw new NotFoundError('invitation');

      const [taken] = await tx
        .select({ username: users.username, email: users.email })
        .from(users)
        .where(
          sql`${users.username} = ${username} or ${users.email} = ${invitation.email}`,
        );
      if (taken) {
        throw new ValidationError(
          taken.username === username ? 'username_taken' : 'email_taken',
        );
      }

      const [created] = await tx
        .insert(users)
        .values({
          tenantId: invitation.tenantId,
          role: invitation.role,
          email: invitation.email,
          username,
          passwordHash,
        })
        .returning();
      return created;
    });

    return {
      token: await this.createSession(user.id),
      user: toSessionUser(user, await this.tenantName(user.tenantId)),
    };
  }

  /** Creates the first super admin if there is none yet. Returns true if created. */
  async bootstrapSuperAdmin(input: {
    username: string;
    email: string;
    password: string;
  }): Promise<boolean> {
    const [existing] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'super_admin'))
      .limit(1);
    if (existing) return false;

    const username = input.username.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(username))
      throw new ValidationError('invalid_username');
    assertPasswordStrength(input.password);
    await this.db.insert(users).values({
      role: 'super_admin',
      tenantId: null,
      username,
      email: normalizeEmail(input.email),
      passwordHash: await hashPassword(input.password),
    });
    return true;
  }

  /** Users the actor may see: all for a super admin, own practice for a manager. */
  async listUsers(actor: SessionUser) {
    if (actor.role === 'technician') throw new ForbiddenError();
    const columns = {
      id: users.id,
      tenantId: users.tenantId,
      role: users.role,
      username: users.username,
      email: users.email,
      status: users.status,
      lastLoginAt: users.lastLoginAt,
    };
    const query = this.db.select(columns).from(users);
    return actor.role === 'super_admin'
      ? query.where(isNull(users.deletedAt)).orderBy(asc(users.username))
      : query
          .where(
            and(
              eq(users.tenantId, actor.tenantId ?? ''),
              isNull(users.deletedAt),
            ),
          )
          .orderBy(asc(users.username));
  }

  async createTenant(actor: SessionUser, name: string) {
    if (actor.role !== 'super_admin') throw new ForbiddenError();
    if (!name.trim()) throw new ValidationError('invalid_name');
    const [row] = await this.db
      .insert(tenants)
      .values({ name: name.trim() })
      .returning();
    return row;
  }

  /** Renames a laboratory. Super admin only. */
  async renameTenant(actor: SessionUser, tenantId: string, name: string) {
    if (actor.role !== 'super_admin') throw new ForbiddenError();
    if (!UUID_PATTERN.test(tenantId)) throw new NotFoundError('tenant');
    const clean = name.trim();
    if (!clean) throw new ValidationError('invalid_name');
    const [row] = await this.db
      .update(tenants)
      .set({ name: clean })
      .where(eq(tenants.id, tenantId))
      .returning();
    if (!row) throw new NotFoundError('tenant');
    return row;
  }

  async listTenants(actor: SessionUser) {
    if (actor.role !== 'super_admin') throw new ForbiddenError();
    return this.db.select().from(tenants).orderBy(asc(tenants.name));
  }

  /**
   * Deletes an account and its sessions. Super admin only, and never their
   * own account, so the platform always keeps one super admin.
   *
   * A user who appears on works is not removed from the database, so the work
   * register keeps their name: the account is closed instead (cannot log in,
   * hidden from users and technician pickers) and its email and password are
   * wiped, which also frees the email for a new invitation.
   */
  async deleteUser(actor: SessionUser, userId: string): Promise<void> {
    if (actor.role !== 'super_admin') throw new ForbiddenError();
    if (!UUID_PATTERN.test(userId)) throw new NotFoundError('user');
    if (userId === actor.id) throw new ValidationError('cannot_delete_self');

    await this.db.transaction(async (tx) => {
      const [user] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, userId), isNull(users.deletedAt)));
      if (!user) throw new NotFoundError('user');

      await tx
        .update(invitations)
        .set({ invitedBy: null })
        .where(eq(invitations.invitedBy, userId));

      const [onWork] = await tx
        .select({ userId: workTechnicians.userId })
        .from(workTechnicians)
        .where(eq(workTechnicians.userId, userId))
        .limit(1);
      if (!onWork) {
        // Sessions go with the user (ON DELETE CASCADE).
        await tx.delete(users).where(eq(users.id, userId));
        return;
      }

      await tx.delete(sessions).where(eq(sessions.userId, userId));
      await tx
        .update(users)
        .set({
          status: 'disabled',
          deletedAt: this.now(),
          email: `deleted-${userId}@deleted.invalid`,
          // Not a valid hash, so no password can ever match it.
          passwordHash: '!deleted',
          failedLogins: 0,
          lockedUntil: null,
        })
        .where(eq(users.id, userId));
    });
  }

  /**
   * Permanently deletes a laboratory with its users, invitations, services
   * and audit entries. Refused while it still has stored files, because the
   * files themselves live in the bucket and must be removed first.
   */
  async deleteTenant(actor: SessionUser, tenantId: string): Promise<void> {
    if (actor.role !== 'super_admin') throw new ForbiddenError();
    if (!UUID_PATTERN.test(tenantId)) throw new NotFoundError('tenant');

    await this.db.transaction(async (tx) => {
      const [tenant] = await tx
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.id, tenantId));
      if (!tenant) throw new NotFoundError('tenant');

      const [file] = await tx
        .select({ id: mediaFiles.id })
        .from(mediaFiles)
        .where(
          and(
            eq(mediaFiles.tenantId, tenantId),
            ne(mediaFiles.status, 'deleted'),
          ),
        )
        .limit(1);
      if (file) throw new ValidationError('tenant_has_files');

      const tenantUsers = tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.tenantId, tenantId));
      await tx
        .update(invitations)
        .set({ invitedBy: null })
        .where(inArray(invitations.invitedBy, tenantUsers));
      await tx.delete(invitations).where(eq(invitations.tenantId, tenantId));
      // Items and technicians of a work go with it (ON DELETE CASCADE).
      await tx.delete(works).where(eq(works.tenantId, tenantId));
      await tx.delete(users).where(eq(users.tenantId, tenantId));
      await tx.delete(mediaFiles).where(eq(mediaFiles.tenantId, tenantId));
      await tx.delete(services).where(eq(services.tenantId, tenantId));
      await tx.delete(doctors).where(eq(doctors.tenantId, tenantId));
      await tx.delete(auditLog).where(eq(auditLog.tenantId, tenantId));
      await tx.delete(tenants).where(eq(tenants.id, tenantId));
    });
  }

  private async tenantName(tenantId: string | null): Promise<string | null> {
    if (!tenantId) return null;
    const [row] = await this.db
      .select({ name: tenants.name })
      .from(tenants)
      .where(eq(tenants.id, tenantId));
    return row?.name ?? null;
  }

  private async createSession(userId: string): Promise<string> {
    const token = newToken();
    await this.db.insert(sessions).values({
      tokenHash: hashToken(token),
      userId,
      expiresAt: new Date(this.now().getTime() + SESSION_TTL_MS),
    });
    return token;
  }

  private async assertEmailFree(email: string): Promise<void> {
    const [taken] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email));
    if (taken) throw new ValidationError('email_taken');
  }
}

function toSessionUser(
  user: typeof users.$inferSelect,
  tenantName: string | null,
): SessionUser {
  return {
    id: user.id,
    tenantId: user.tenantId,
    tenantName,
    role: user.role,
    username: user.username,
  };
}

function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(normalized))
    throw new ValidationError('invalid_email');
  return normalized;
}

function assertPasswordStrength(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH || password.length > 200) {
    throw new ValidationError('weak_password');
  }
}
