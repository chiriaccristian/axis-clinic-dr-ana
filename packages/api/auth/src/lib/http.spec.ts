import { tenants, type Db } from '@org/api-data';
import express from 'express';
import request from 'supertest';
import { AuthService } from './auth.service';
import { createAuthRouter, errorHandler } from './http';
import type { InvitationEmail, Mailer } from './mailer';
import { createTestDb } from './test-db';

class RecordingMailer implements Mailer {
  sent: InvitationEmail[] = [];
  constructor(private readonly enabled: boolean) {}
  async sendInvitation(invitation: InvitationEmail): Promise<boolean> {
    if (this.enabled) this.sent.push(invitation);
    return this.enabled;
  }
}

class FailingMailer implements Mailer {
  async sendInvitation(): Promise<boolean> {
    throw new Error('brevo_send_failed_401');
  }
}

describe('auth HTTP API', () => {
  let db: Db;
  let close: () => Promise<void>;
  let mailer: RecordingMailer;
  let app: express.Express;
  let clinicA: string;
  let clinicB: string;

  function buildApp(m: Mailer) {
    const a = express();
    a.use(express.json());
    a.use(
      '/api',
      createAuthRouter(new AuthService(db), m, {
        appUrl: 'https://crm.test',
        secureCookies: false,
      }),
    );
    a.use(errorHandler);
    return a;
  }

  async function loginAs(username: string, password: string) {
    const agent = request.agent(app);
    await agent
      .post('/api/auth/login')
      .send({ username, password })
      .expect(200);
    return agent;
  }

  async function onboard(
    by: ReturnType<typeof request.agent>,
    username: string,
    role: string,
    tenantId?: string,
  ) {
    const res = await by
      .post('/api/invitations')
      .send({ email: `${username}@example.com`, role, tenantId })
      .expect(201);
    const token = new URL(res.body.data.acceptUrl).hash.replace('#token=', '');
    const agent = request.agent(app);
    await agent
      .post('/api/auth/accept-invitation')
      .send({ token, username, password: 'parola-sigura-1' })
      .expect(201);
    return agent;
  }

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    mailer = new RecordingMailer(false);
    app = buildApp(mailer);
    await new AuthService(db).bootstrapSuperAdmin({
      username: 'admin',
      email: 'admin@example.com',
      password: 'parola-admin-1',
    });
    [{ id: clinicA }, { id: clinicB }] = await db
      .insert(tenants)
      .values([{ name: 'Clinica A' }, { name: 'Clinica B' }])
      .returning();
  });

  afterAll(() => close());

  it('sets an httpOnly, SameSite=Strict session cookie on login', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'parola-admin-1' })
      .expect(200);
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/crm_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(res.body.data).toMatchObject({
      username: 'admin',
      role: 'super_admin',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('returns the same 401 for wrong password and unknown user', async () => {
    const a = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'x-gresit-x' });
    const b = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nu-exista', password: 'x-gresit-x' });
    expect([a.status, b.status]).toEqual([401, 401]);
    expect(a.body).toEqual(b.body);
  });

  it('rejects unauthenticated requests', async () => {
    await request(app).get('/api/auth/me').expect(401);
    await request(app).get('/api/users').expect(401);
    await request(app)
      .post('/api/invitations')
      .send({ email: 'a@b.ro', role: 'technician' })
      .expect(401);
    await request(app).post('/api/tenants').send({ name: 'X' }).expect(401);
    await request(app)
      .put(`/api/tenants/${clinicA}`)
      .send({ name: 'X' })
      .expect(401);
  });

  it('runs the full flow: admin → manager → technician, each with the right access', async () => {
    const admin = await loginAs('admin', 'parola-admin-1');
    const manager = await onboard(admin, 'manager.a', 'manager', clinicA);
    const technician = await onboard(manager, 'tehnician.ana', 'technician');

    const me = await technician.get('/api/auth/me').expect(200);
    expect(me.body.data).toMatchObject({
      username: 'tehnician.ana',
      role: 'technician',
      tenantId: clinicA,
      tenantName: 'Clinica A',
    });
    const adminMe = await admin.get('/api/auth/me').expect(200);
    expect(adminMe.body.data.tenantName).toBeNull();

    // Wrong role.
    await technician.get('/api/users').expect(403);
    await technician
      .post('/api/invitations')
      .send({ email: 'x@example.com', role: 'technician' })
      .expect(403);
    await manager.post('/api/tenants').send({ name: 'Clinica C' }).expect(403);
    await manager
      .put(`/api/tenants/${clinicA}`)
      .send({ name: 'Furat' })
      .expect(403);
    await manager
      .post('/api/invitations')
      .send({ email: 'y@example.com', role: 'super_admin' })
      .expect(403);

    // Other tenant: a manager of clinic B does not see clinic A's users.
    const managerB = await onboard(admin, 'manager.b', 'manager', clinicB);
    const users = await managerB.get('/api/users').expect(200);
    expect(
      users.body.data.map((u: { username: string }) => u.username),
    ).toEqual(['manager.b']);

    // Super admin manages clinics.
    await admin.post('/api/tenants').send({ name: 'Clinica C' }).expect(201);
    const renamed = await admin
      .put(`/api/tenants/${clinicB}`)
      .send({ name: 'Clinica B nouă' })
      .expect(200);
    expect(renamed.body.data).toMatchObject({
      id: clinicB,
      name: 'Clinica B nouă',
    });
    const list = await admin.get('/api/tenants').expect(200);
    expect(list.body.data).toHaveLength(3);
  });

  it('logs out and invalidates the session', async () => {
    const admin = await loginAs('admin', 'parola-admin-1');
    await admin.post('/api/auth/logout').expect(204);
    await admin.get('/api/auth/me').expect(401);
  });

  it('emails the invitation when a provider is configured and hides the link', async () => {
    const sending = new RecordingMailer(true);
    app = buildApp(sending);
    const admin = await loginAs('admin', 'parola-admin-1');
    const res = await admin
      .post('/api/invitations')
      .send({ email: 'Nou@Example.com', role: 'technician', tenantId: clinicA })
      .expect(201);
    expect(res.body.data).toMatchObject({ emailed: true });
    expect(res.body.data.acceptUrl).toBeUndefined();
    expect(sending.sent[0].to).toBe('nou@example.com');
    expect(sending.sent[0].acceptUrl).toMatch(
      /^https:\/\/crm\.test\/accept-invitation#token=/,
    );
    expect(sending.sent[0].role).toBe('technician');
    expect(sending.sent[0].labName).toEqual(expect.any(String));
    app = buildApp(mailer);
  });

  it('keeps the invitation and returns the link when the email provider fails', async () => {
    const errors = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    app = buildApp(new FailingMailer());
    const admin = await loginAs('admin', 'parola-admin-1');
    const res = await admin
      .post('/api/invitations')
      .send({
        email: 'esec@example.com',
        role: 'technician',
        tenantId: clinicA,
      })
      .expect(201);
    expect(res.body.data).toMatchObject({ emailed: false, emailFailed: true });
    expect(res.body.data.acceptUrl).toMatch(
      /^https:\/\/crm\.test\/accept-invitation#token=/,
    );
    // The log names the invitation, never the recipient.
    expect(JSON.stringify(errors.mock.calls)).not.toContain('esec@example.com');
    errors.mockRestore();
    app = buildApp(mailer);
  });

  it('answers bad input with a 400 in the standard error shape', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 42 })
      .expect(400);
    expect(res.body).toEqual({
      error: { code: 'invalid_username', message: 'Invalid input' },
    });
  });

  it('lets a super admin delete users and laboratories over HTTP', async () => {
    const admin = await loginAs('admin', 'parola-admin-1');
    const [{ id: labId }] = await db
      .insert(tenants)
      .values({ name: 'Laborator HTTP' })
      .returning();
    const manager = await onboard(admin, 'manager.http', 'manager', labId);
    const technician = await onboard(manager, 'tehnician.http', 'technician');
    const technicianId = (await technician.get('/api/auth/me').expect(200)).body
      .data.id;

    await manager.delete(`/api/users/${technicianId}`).expect(403);
    await manager.delete(`/api/tenants/${labId}`).expect(403);

    await admin.delete(`/api/users/${technicianId}`).expect(204);
    await technician.get('/api/auth/me').expect(401);
    await admin.delete(`/api/users/${technicianId}`).expect(404);

    await admin.delete(`/api/tenants/${labId}`).expect(204);
    await manager.get('/api/auth/me').expect(401);
    await admin.delete(`/api/tenants/${labId}`).expect(404);
  });
});
