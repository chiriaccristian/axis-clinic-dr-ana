import {
  AuthService,
  createAuthRouter,
  createRequireUser,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { createCabinetApp } from '@org/cabinet-api-core';
import {
  appointments,
  digestRuns,
  locations,
  patients,
  procedures,
  tenants,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import request from 'supertest';
import { DigestService } from './digest.service';
import { createDigestRouter } from './http';
import type { Email, Mailer } from './mailer';

const SCHEDULER = 'digest@example-project.iam.gserviceaccount.com';

/** Users log in with their address; the scheduler token is "scheduler". */
const google: GoogleVerifier = {
  verify: async (credential) =>
    credential === 'bad'
      ? null
      : {
          email: credential === 'scheduler' ? SCHEDULER : credential,
          emailVerified: credential !== 'unverified',
          name: null,
        },
};

describe('evening digest', () => {
  let db: Db;
  let close: () => Promise<void>;
  let sent: Email[];
  let failNext: boolean;
  let errors: string[];
  let service: DigestService;
  let tenantId: string;
  let otherTenant: string;

  const mailer: Mailer = {
    send: async (email) => {
      if (failNext) {
        failNext = false;
        throw new Error('brevo_send_failed_500');
      }
      sent.push(email);
    },
  };

  function appFor(scheduler: boolean) {
    const auth = new AuthService(db, google);
    const options = { secureCookies: false, googleClientId: 'id' };
    return createCabinetApp({
      logError: () => undefined,
      mount: (api) => {
        api.use(createAuthRouter(auth, options));
        api.use(
          createDigestRouter(
            service,
            createRequireUser(auth, options),
            scheduler ? { verifier: google, serviceAccount: SCHEDULER } : null,
          ),
        );
      },
    });
  }

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    const auth = new AuthService(db, google);
    await auth.ensureSetup({
      practiceName: 'Cabinet Test',
      users: [{ email: 'doctor@example.com', role: 'owner' }],
    });
    [{ id: tenantId }] = await db.select().from(tenants);
    [{ id: otherTenant }] = await db
      .insert(tenants)
      .values({ name: 'Alt cabinet', digestEmail: 'alt@example.com' })
      .returning();
    errors = [];
    service = new DigestService(db, mailer, (message) => errors.push(message));

    const [alfa] = await db
      .insert(locations)
      .values({
        tenantId,
        name: 'Clinica Alfa',
        address: 'Str. Exemplu 1',
        mapsUrl: 'https://maps.example.com/alfa',
        color: '#62303f',
      })
      .returning();
    const [extraction] = await db
      .insert(procedures)
      .values({ tenantId, name: 'Extracție', line: 'surgery', durationMin: 45 })
      .returning();
    const [patient] = await db
      .insert(patients)
      .values({
        id: crypto.randomUUID(),
        tenantId,
        number: 1,
        data: 'v1.secret',
      })
      .returning();
    const slot = (start: string, end: string, extra: object = {}) => ({
      tenantId,
      locationId: alfa.id,
      startsAt: new Date(start),
      endsAt: new Date(end),
      ...extra,
    });
    await db.insert(appointments).values([
      // Tomorrow (23 Dec in Bucharest), with a patient: only the procedure shows.
      slot('2026-12-23T07:30:00Z', '2026-12-23T08:15:00Z', {
        procedureId: extraction.id,
        patientId: patient.id,
      }),
      slot('2026-12-23T10:00:00Z', '2026-12-23T11:00:00Z'),
      slot('2026-12-23T12:00:00Z', '2026-12-23T12:30:00Z', {
        status: 'cancelled',
      }),
      // Today and the day after: left out.
      slot('2026-12-22T15:00:00Z', '2026-12-22T16:00:00Z'),
      slot('2026-12-23T22:30:00Z', '2026-12-23T23:00:00Z'),
    ]);
  });

  beforeEach(() => {
    sent = [];
    failNext = false;
  });

  afterAll(() => close());

  it('keeps the address per practice, for logged-in users only', async () => {
    const app = appFor(true);
    expect((await request(app).get('/api/settings/digest')).status).toBe(401);
    const doctor = request.agent(app);
    await doctor
      .post('/api/auth/google')
      .send({ credential: 'doctor@example.com' });
    expect((await doctor.get('/api/settings/digest')).body.data).toMatchObject({
      email: null,
    });
    const bad = await doctor.put('/api/settings/digest').send({ email: 'nu' });
    expect(bad.body.error.code).toBe('invalid_email');
    expect(
      (await doctor.put('/api/settings/digest').send({ email: 7 })).status,
    ).toBe(400);
    const put = await doctor
      .put('/api/settings/digest')
      .send({ email: 'Doctor@Example.com' })
      .expect(200);
    expect(put.body.data).toMatchObject({
      email: 'doctor@example.com',
      enabled: true,
    });
    expect((await doctor.get('/api/settings/digest')).body.data).toMatchObject({
      email: 'doctor@example.com',
    });
    // Pause and resume keep the address.
    expect(
      (await doctor.put('/api/settings/digest').send({ enabled: 'nu' })).body
        .error.code,
    ).toBe('invalid_enabled');
    expect(
      (await doctor.put('/api/settings/digest').send({})).body.error.code,
    ).toBe('invalid_email');
    const paused = await doctor
      .put('/api/settings/digest')
      .send({ enabled: false })
      .expect(200);
    expect(paused.body.data).toMatchObject({
      email: 'doctor@example.com',
      enabled: false,
    });
    const resumed = await doctor
      .put('/api/settings/digest')
      .send({ enabled: true })
      .expect(200);
    expect(resumed.body.data).toMatchObject({ enabled: true });
  });

  it('only lets the scheduler trigger it', async () => {
    const app = appFor(true);
    const post = (token?: string) => {
      const call = request(app).post('/api/internal/digest');
      return token ? call.set('Authorization', `Bearer ${token}`) : call;
    };
    expect((await post()).status).toBe(401);
    expect((await post('bad')).status).toBe(401);
    expect((await post('unverified')).status).toBe(401);
    expect((await post('doctor@example.com')).status).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/internal/digest')
          .set('Authorization', 'Basic x')
      ).status,
    ).toBe(401);
    const off = await request(appFor(false)).post('/api/internal/digest');
    expect(off.status).toBe(503);
    expect(sent).toEqual([]);
  });

  it("sends tomorrow's agenda without patient data, once per day", async () => {
    const now = new Date('2026-12-22T20:00:00Z'); // 22:00 in Bucharest
    const first = await service.sendTomorrow(now);
    expect(first).toEqual({
      day: '2026-12-23',
      sent: 2,
      skipped: 0,
      failed: 0,
    });
    const mine = sent.find((email) => email.to === 'doctor@example.com');
    expect(mine?.subject).toBe('Mâine, miercuri, 23 decembrie: 2 programări');
    expect(mine?.text).toBe(
      [
        'Programul tău de mâine, miercuri, 23 decembrie:',
        '',
        '09:30–10:15  Extracție (chirurgie)\n   Clinica Alfa, Str. Exemplu 1\n   https://maps.example.com/alfa',
        '12:00–13:00  Timp rezervat\n   Clinica Alfa, Str. Exemplu 1\n   https://maps.example.com/alfa',
        '',
      ].join('\n'),
    );
    expect(mine?.html).not.toContain('secret');
    // The other practice has no slots: it still hears that the day is free.
    expect(sent.find((email) => email.to === 'alt@example.com')?.text).toBe(
      'Mâine nu ai programări.\n',
    );

    const again = await service.sendTomorrow(now);
    expect(again).toMatchObject({ sent: 0, skipped: 2 });
    expect(sent).toHaveLength(2);
  });

  it('retries a practice whose e-mail failed, logging only its id', async () => {
    const now = new Date('2026-12-23T20:00:00Z');
    failNext = true;
    const first = await service.sendTomorrow(now);
    expect(first).toMatchObject({ day: '2026-12-24', sent: 1, failed: 1 });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(
      /^digest failed for [0-9a-f-]{36}: brevo_send_failed_500$/,
    );
    expect(errors[0]).not.toContain('@');
    const retry = await service.sendTomorrow(now);
    expect(retry).toMatchObject({ sent: 1, skipped: 1, failed: 0 });
    const runs = await db.select().from(digestRuns);
    expect(runs.map((run) => run.day).sort()).toEqual([
      '2026-12-23',
      '2026-12-23',
      '2026-12-24',
      '2026-12-24',
    ]);
    const settings = await service.settings(tenantId);
    expect(settings.lastDay).toBe('2026-12-24');
    expect(settings.lastSentAt).toEqual(expect.any(String));
  });

  it('answers the scheduler with the counts and skips practices without address', async () => {
    await service.setEmail(otherTenant, null);
    // The endpoint uses the real clock; pin it so the day it records never
    // collides with the fixed days of the other tests (it did on 2026-12-30).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2031-01-01T20:00:00Z'));
    const res = await request(appFor(true))
      .post('/api/internal/digest')
      .set('Authorization', 'Bearer scheduler')
      .expect(200)
      .then(
        (response) => {
          vi.useRealTimers();
          return response;
        },
        (error: unknown) => {
          vi.useRealTimers();
          throw error;
        },
      );
    expect(res.body.data).toMatchObject({
      sent: expect.any(Number),
      failed: 0,
    });
    expect(sent.every((email) => email.to === 'doctor@example.com')).toBe(true);
    expect(await service.settings(crypto.randomUUID())).toEqual({
      email: null,
      enabled: true,
      lastSentAt: null,
      lastDay: null,
    });
  });

  it('sends nothing to a practice that paused it, keeping its address', async () => {
    await service.setEnabled(tenantId, false);
    const result = await service.sendTomorrow(new Date('2027-03-01T20:00:00Z'));
    expect(result).toMatchObject({ sent: 0, skipped: 0, failed: 0 });
    expect(sent).toEqual([]);
    expect(await service.settings(tenantId)).toMatchObject({
      email: 'doctor@example.com',
      enabled: false,
    });
    await service.setEnabled(tenantId, true);
    expect(
      (await service.sendTomorrow(new Date('2027-03-01T20:00:00Z'))).sent,
    ).toBe(1);
  });

  it('logs unknown failures without details', async () => {
    const broken = new DigestService(
      db,
      {
        send: async () => {
          throw 'boom';
        },
      },
      (message) => errors.push(message),
    );
    const result = await broken.sendTomorrow(new Date('2026-12-30T20:00:00Z'));
    expect(result.failed).toBe(1);
    expect(errors.at(-1)).toMatch(/: unknown$/);
    // Default logger stays quiet.
    const quiet = new DigestService(db, {
      send: async () => Promise.reject(new Error('x')),
    });
    expect(
      (await quiet.sendTomorrow(new Date('2027-01-05T20:00:00Z'))).failed,
    ).toBe(1);
  });

  it('passes the recall count for the day into the e-mail', async () => {
    const asked: string[] = [];
    const mails: Email[] = [];
    const withRecalls = new DigestService(
      db,
      { send: async (email) => void mails.push(email) },
      () => undefined,
      async (tenant, day) => {
        asked.push(day);
        expect(tenant).toBe(tenantId);
        return 2;
      },
    );
    await withRecalls.sendTomorrow(new Date('2027-02-10T20:00:00Z'));
    expect(asked).toEqual(['2027-02-11']);
    const mine = mails.find((email) => email.to === 'doctor@example.com');
    expect(mine?.text).toContain('De rechemat: 2 pacienți.');
  });
});
