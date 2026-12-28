import {
  AuthService,
  createAuthRouter,
  createRequireUser,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { createCabinetApp } from '@org/cabinet-api-core';
import {
  AuditRepository,
  consentTemplateVersions,
  tenants,
  userSignatures,
  users,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { PatientCrypto, PatientsService } from '@org/cabinet-api-patients';
import { ConsentCrypto } from './consent-crypto';
import { DocumentsService } from './documents.service';
import { ConsentCopyService } from './copy.service';
import { createConsentsRouter } from './http';
import { ConsentPdfService, readConsentFonts } from './pdf.service';
import { Catalog } from '@org/cabinet-api-catalog';
import { join } from 'node:path';
import { RecommendationsService } from './recommendations.service';
import { SignaturesService } from './signatures.service';
import { TemplatesService } from './templates.service';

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

const body = (risk: string) => ({
  sections: [
    {
      id: 'consimtamant',
      title: 'Consimțământ informat',
      blocks: [
        { type: 'provider', id: 'furnizor' },
        { type: 'text', id: 'riscuri', text: risk },
        {
          type: 'signature',
          id: 'semnatura',
          label: 'Semnătura pacientului',
          by: 'patient',
          stage: 'before',
        },
      ],
    },
  ],
});

describe('consent routes', () => {
  let db: Db;
  let close: () => Promise<void>;
  let app: ReturnType<typeof createCabinetApp>;
  let doctor: Agent;
  let assistant: Agent;
  let otherDoctor: Agent;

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
    // A second practice, to prove one never sees the other's forms.
    const [other] = await db
      .insert(tenants)
      .values({ name: 'Alt cabinet' })
      .returning();
    await db
      .insert(users)
      .values({ tenantId: other.id, email: 'alt@example.com', role: 'owner' });
    const options = { secureCookies: false, googleClientId: 'id' };
    const crypto = new ConsentCrypto(randomBytes(32));
    const signatures = new SignaturesService(db, crypto);
    const documents = new DocumentsService(
      db,
      crypto,
      new PatientsService(db, new PatientCrypto(randomBytes(32))),
      signatures,
    );
    const pdfs = new ConsentPdfService(
      db,
      documents,
      new Catalog(db),
      readConsentFonts(join(__dirname, '../../fonts')),
    );
    const recommendations = new RecommendationsService(
      db,
      documents,
      readConsentFonts(join(__dirname, '../../fonts')),
    );
    app = createCabinetApp({
      logError: () => undefined,
      mount: (api) => {
        api.use(createAuthRouter(auth, options));
        api.use(
          createConsentsRouter(
            signatures,
            new TemplatesService(db),
            documents,
            pdfs,
            new ConsentCopyService(
              documents,
              pdfs,
              recommendations,
              new Catalog(db),
              null,
              () => undefined,
            ),
            recommendations,
            createRequireUser(auth, options),
          ),
        );
      },
    });
    doctor = await login('doctor@example.com');
    assistant = await login('asistent@example.com');
    otherDoctor = await login('alt@example.com');
  });

  afterAll(() => close());

  it('needs a session', async () => {
    for (const path of ['/api/settings/signature', '/api/consent-templates'])
      expect((await request(app).get(path)).status).toBe(401);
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

  it('imports a form and versions it only when its text changes', async () => {
    const first = await doctor
      .post('/api/consent-templates')
      .send({ key: 'toxina', name: 'Toxină', body: body('Vânătăi.') })
      .expect(200);
    expect(first.body.data).toMatchObject({
      key: 'toxina',
      name: 'Toxină',
      version: 1,
      active: true,
    });
    expect(first.body.data.sha256).toMatch(/^[0-9a-f]{64}$/);

    // Same text: no new version, but the name follows.
    const same = await doctor
      .post('/api/consent-templates')
      .send({
        key: 'toxina',
        name: 'Toxină botulinică',
        body: body('Vânătăi.'),
      })
      .expect(200);
    expect(same.body.data).toMatchObject({
      version: 1,
      name: 'Toxină botulinică',
      versionId: first.body.data.versionId,
    });

    const changed = await doctor
      .post('/api/consent-templates')
      .send({ key: 'toxina', name: 'Toxină botulinică', body: body('Edem.') })
      .expect(200);
    expect(changed.body.data.version).toBe(2);
    expect(changed.body.data.sha256).not.toBe(first.body.data.sha256);
    expect(changed.body.data.body.sections[0].blocks[1].text).toBe('Edem.');
    // The first version is kept for the documents signed on it.
    expect(await db.select().from(consentTemplateVersions)).toHaveLength(2);

    await doctor
      .post('/api/consent-templates')
      .send({ key: 'buze', name: 'Augmentare buze', body: body('Noduli.') })
      .expect(200);
    const id = changed.body.data.id;
    await assistant
      .put(`/api/consent-templates/${id}/active`)
      .send({ active: false })
      .expect(200);
    const list = await doctor.get('/api/consent-templates').expect(200);
    expect(
      list.body.data.map((t: { name: string; version: number }) => [
        t.name,
        t.version,
      ]),
    ).toEqual([
      ['Augmentare buze', 1],
      ['Toxină botulinică', 2],
    ]);
    expect(
      (await doctor.get(`/api/consent-templates/${id}`)).body.data.active,
    ).toBe(false);

    const me = (await doctor.get('/api/auth/me')).body.data;
    const history = await new AuditRepository(db).history(
      me.tenantId,
      'consent_template',
      id,
    );
    expect(history).toHaveLength(4);
  });

  it("never shows or changes another practice's forms", async () => {
    const [mine] = (await doctor.get('/api/consent-templates')).body.data;
    expect((await otherDoctor.get('/api/consent-templates')).body.data).toEqual(
      [],
    );
    await otherDoctor.get(`/api/consent-templates/${mine.id}`).expect(404);
    await otherDoctor
      .put(`/api/consent-templates/${mine.id}/active`)
      .send({ active: false })
      .expect(404);
    // The same key in another practice is a separate form.
    const theirs = await otherDoctor
      .post('/api/consent-templates')
      .send({ key: mine.key, name: 'Al lor', body: body('Altceva.') })
      .expect(200);
    expect(theirs.body.data.id).not.toBe(mine.id);
    expect(theirs.body.data.version).toBe(1);
  });

  it('refuses invalid forms and ids', async () => {
    const bad = await doctor
      .post('/api/consent-templates')
      .send({ key: 'x-y', name: 'X', body: { sections: [] } });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('invalid_template_body');
    await doctor.get('/api/consent-templates/abc').expect(404);
    const [form] = (await doctor.get('/api/consent-templates')).body.data;
    const active = await doctor
      .put(`/api/consent-templates/${form.id}/active`)
      .send({ active: 'da' });
    expect(active.body.error.code).toBe('invalid_active');
  });
});
