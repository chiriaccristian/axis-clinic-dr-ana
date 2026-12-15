import {
  doctors,
  NotFoundError,
  services,
  tenants,
  users,
  ValidationError,
  works,
  WorksRepository,
  type Db,
} from '@org/api-data';
import { eq } from 'drizzle-orm';
import {
  AuthService,
  ForbiddenError,
  InvalidCredentialsError,
  type SessionUser,
} from './auth.service';
import { createTestDb } from './test-db';

describe('AuthService', () => {
  let db: Db;
  let close: () => Promise<void>;
  let now: Date;
  let auth: AuthService;
  let admin: SessionUser;
  let clinicA: string;
  let clinicB: string;

  async function invite(
    actor: SessionUser,
    email: string,
    role: SessionUser['role'],
    tenantId?: string,
  ) {
    return auth.createInvitation(actor, { email, role, tenantId });
  }

  async function createUser(
    actor: SessionUser,
    username: string,
    role: SessionUser['role'],
    tenantId?: string,
  ) {
    const { token } = await invite(
      actor,
      `${username}@example.com`,
      role,
      tenantId,
    );
    return (
      await auth.acceptInvitation({
        token,
        username,
        password: 'parola-sigura-1',
      })
    ).user;
  }

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    now = new Date('2026-10-21T10:00:00Z');
    auth = new AuthService(db, () => now);
    await auth.bootstrapSuperAdmin({
      username: 'Admin',
      email: 'admin@example.com',
      password: 'parola-admin-1',
    });
    admin = (await auth.login('admin', 'parola-admin-1')).user;
    [{ id: clinicA }, { id: clinicB }] = await db
      .insert(tenants)
      .values([{ name: 'Clinica A' }, { name: 'Clinica B' }])
      .returning();
  });

  afterAll(() => close());

  it('bootstraps the super admin only once', async () => {
    expect(admin).toMatchObject({
      username: 'admin',
      role: 'super_admin',
      tenantId: null,
    });
    expect(
      await auth.bootstrapSuperAdmin({
        username: 'altul',
        email: 'x@example.com',
        password: 'parola-sigura-1',
      }),
    ).toBe(false);
  });

  it('logs in with username (case-insensitive) and resolves the session', async () => {
    const { token, user } = await auth.login(' ADMIN ', 'parola-admin-1');
    expect(await auth.authenticate(token)).toEqual(user);
    await auth.logout(token);
    expect(await auth.authenticate(token)).toBeNull();
  });

  it('rejects wrong passwords and unknown users the same way', async () => {
    await expect(auth.login('admin', 'gresit-gresit')).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
    await expect(auth.login('nimeni', 'gresit-gresit')).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
  });

  it('locks the account for 15 minutes after 5 failed attempts', async () => {
    await createUser(admin, 'blocat', 'technician', clinicA);
    for (let i = 0; i < 5; i++) {
      await expect(
        auth.login('blocat', 'gresit-gresit'),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);
    }
    await expect(
      auth.login('blocat', 'parola-sigura-1'),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    now = new Date(now.getTime() + 16 * 60 * 1000);
    await expect(
      auth.login('blocat', 'parola-sigura-1'),
    ).resolves.toBeDefined();
  });

  it('expires sessions after 12 hours', async () => {
    const { token } = await auth.login('admin', 'parola-admin-1');
    now = new Date(now.getTime() + 13 * 60 * 60 * 1000);
    expect(await auth.authenticate(token)).toBeNull();
  });

  it('lets a manager invite only into their own clinic, and never a super admin', async () => {
    const manager = await createUser(admin, 'manager.a', 'manager', clinicA);
    const technician = await createUser(
      manager,
      'tehnician.ana',
      'technician',
      clinicB,
    );
    expect(technician).toMatchObject({ role: 'technician', tenantId: clinicA });
    await expect(
      invite(manager, 'boss@example.com', 'super_admin'),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      invite(technician, 'x@example.com', 'technician'),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('requires a clinic when a super admin invites a manager or technician', async () => {
    await expect(
      invite(admin, 'fara@example.com', 'technician'),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('accepts an invitation only once and rejects taken usernames', async () => {
    const { token } = await invite(
      admin,
      'dublu@example.com',
      'technician',
      clinicA,
    );
    await expect(
      auth.acceptInvitation({
        token,
        username: 'admin',
        password: 'parola-sigura-1',
      }),
    ).rejects.toMatchObject({ code: 'username_taken' });
    // A failed accept rolls back, so the invitation can still be used.
    await auth.acceptInvitation({
      token,
      username: 'dublu',
      password: 'parola-sigura-1',
    });
    await expect(
      auth.acceptInvitation({
        token,
        username: 'dublu2',
        password: 'parola-sigura-1',
      }),
    ).rejects.toMatchObject({ entity: 'invitation' });
  });

  it('rejects expired invitations, weak passwords and bad usernames', async () => {
    const { token } = await invite(
      admin,
      'expirat@example.com',
      'technician',
      clinicA,
    );
    await expect(
      auth.acceptInvitation({ token, username: 'ok.user', password: 'scurt' }),
    ).rejects.toMatchObject({ code: 'weak_password' });
    await expect(
      auth.acceptInvitation({
        token,
        username: 'cu spatiu',
        password: 'parola-sigura-1',
      }),
    ).rejects.toMatchObject({ code: 'invalid_username' });
    now = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
    await expect(
      auth.acceptInvitation({
        token,
        username: 'expirat',
        password: 'parola-sigura-1',
      }),
    ).rejects.toMatchObject({ entity: 'invitation' });
  });

  it('shows a manager only the users of their own clinic', async () => {
    const managerB = await createUser(admin, 'manager.b', 'manager', clinicB);
    const visible = await auth.listUsers(managerB);
    expect(visible.every((u) => u.tenantId === clinicB)).toBe(true);
    expect(visible.map((u) => u.username)).not.toContain('tehnician.ana');
    expect((await auth.listUsers(admin)).length).toBeGreaterThan(
      visible.length,
    );
  });

  it('lets only a super admin delete a user, never themselves', async () => {
    const manager = await createUser(
      admin,
      'manager.sters',
      'manager',
      clinicA,
    );
    const technician = await createUser(
      manager,
      'tehnician.sters',
      'technician',
    );
    const { token } = await auth.login('tehnician.sters', 'parola-sigura-1');

    await expect(
      auth.deleteUser(manager, technician.id),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(auth.deleteUser(admin, admin.id)).rejects.toMatchObject({
      code: 'cannot_delete_self',
    });

    // The manager invited the technician; deleting the manager keeps that history.
    await auth.deleteUser(admin, manager.id);
    await auth.deleteUser(admin, technician.id);
    expect(await auth.authenticate(token)).toBeNull();
    expect((await auth.listUsers(admin)).map((u) => u.username)).not.toContain(
      'tehnician.sters',
    );
    await expect(auth.deleteUser(admin, technician.id)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(auth.deleteUser(admin, 'nu-e-uuid')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('closes the account of a user who is on a work but keeps the name on it', async () => {
    const [{ id: labId }] = await db
      .insert(tenants)
      .values({ name: 'Laborator lucrări' })
      .returning();
    const manager = await createUser(
      admin,
      'manager.lucrari',
      'manager',
      labId,
    );
    const [doctor] = await db
      .insert(doctors)
      .values({ tenantId: labId, name: 'Dr. Test' })
      .returning();
    await new WorksRepository(db).create(labId, {
      doctorId: doctor.id,
      patientName: null,
      receivedOn: '2026-12-01',
      dueOn: null,
      deliveredOn: null,
      shade: null,
      status: 'received',
      paymentStatus: 'unpaid',
      adjustmentBani: 0,
      adjustmentReason: null,
      totalBani: 0,
      notes: null,
      items: [],
      technicianIds: [manager.id],
    });

    const { token } = await auth.login('manager.lucrari', 'parola-sigura-1');
    await auth.deleteUser(admin, manager.id);

    // The account is closed and hidden, but the register keeps the name.
    expect(await auth.authenticate(token)).toBeNull();
    await expect(
      auth.login('manager.lucrari', 'parola-sigura-1'),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect((await auth.listUsers(admin)).some((u) => u.id === manager.id)).toBe(
      false,
    );
    const register = new WorksRepository(db);
    expect(await register.listTeam(labId)).toEqual([]);
    const [kept] = await register.listReceived(labId, {
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(kept.technicians).toEqual([
      { userId: manager.id, username: 'manager.lucrari' },
    ]);
    const [row] = await db.select().from(users).where(eq(users.id, manager.id));
    expect(row.email).not.toContain('@example.com');
    expect(row.deletedAt).not.toBeNull();
    // The email is free for a new invitation.
    await expect(
      invite(admin, 'manager.lucrari@example.com', 'technician', labId),
    ).resolves.toBeTruthy();
    // Deleting it again finds nothing.
    await expect(auth.deleteUser(admin, manager.id)).rejects.toBeInstanceOf(
      NotFoundError,
    );

    // The laboratory itself can still go, works included.
    await auth.deleteTenant(admin, labId);
    expect(
      await db.select().from(works).where(eq(works.tenantId, labId)),
    ).toEqual([]);
  });

  it('lets only a super admin rename a laboratory', async () => {
    const [{ id: labId }] = await db
      .insert(tenants)
      .values({ name: 'Laborator 01' })
      .returning();
    const manager = await createUser(admin, 'manager.rename', 'manager', labId);

    await expect(
      auth.renameTenant(manager, labId, 'Alt nume'),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(auth.renameTenant(admin, labId, '  ')).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(
      auth.renameTenant(admin, '00000000-0000-4000-8000-000000000000', 'X'),
    ).rejects.toBeInstanceOf(NotFoundError);

    const renamed = await auth.renameTenant(admin, labId, '  Laborator Nou ');
    expect(renamed).toMatchObject({ id: labId, name: 'Laborator Nou' });
    // Its people stay in it.
    expect(
      (await db.select().from(users).where(eq(users.tenantId, labId))).length,
    ).toBe(1);
  });

  it('deletes a laboratory with its users, invitations, services and doctors', async () => {
    const [{ id: labId }] = await db
      .insert(tenants)
      .values({ name: 'Laborator de șters' })
      .returning();
    const manager = await createUser(admin, 'manager.lab', 'manager', labId);
    await invite(manager, 'in-asteptare@example.com', 'technician');
    await db.insert(services).values({ tenantId: labId, name: 'Coroană' });
    await db.insert(doctors).values({ tenantId: labId, name: 'Dr. Test' });

    await expect(auth.deleteTenant(manager, labId)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await auth.deleteTenant(admin, labId);

    expect((await auth.listTenants(admin)).map((t) => t.id)).not.toContain(
      labId,
    );
    expect(
      await db.select().from(users).where(eq(users.tenantId, labId)),
    ).toEqual([]);
    expect(
      await db.select().from(services).where(eq(services.tenantId, labId)),
    ).toEqual([]);
    expect(
      await db.select().from(doctors).where(eq(doctors.tenantId, labId)),
    ).toEqual([]);
    await expect(auth.deleteTenant(admin, labId)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    // Other laboratories are untouched.
    expect((await auth.listTenants(admin)).map((t) => t.id)).toContain(clinicA);
  });
});
