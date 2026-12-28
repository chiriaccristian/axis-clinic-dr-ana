import {
  AuthService,
  createAuthRouter,
  createRequireUser,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { createCabinetApp } from '@org/cabinet-api-core';
import {
  AuditRepository,
  consentDocuments,
  consentSignatures,
  patients as patientsTable,
  tenants,
  users,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import { PatientCrypto, PatientsService } from '@org/cabinet-api-patients';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { ConsentCrypto } from './consent-crypto';
import { ConsentCopyService, type CopyEmail } from './copy.service';
import { DocumentsService } from './documents.service';
import { createConsentsRouter } from './http';
import { ConsentPdfService, readConsentFonts } from './pdf.service';
import { Catalog } from '@org/cabinet-api-catalog';
import { EMPTY_PRACTICE_PROFILE } from '@org/cabinet-models';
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

/** A fictional form: patient fields and decision, doctor plan, a post sheet. */
const form = {
  key: 'formular-test',
  name: 'Formular test',
  body: {
    sections: [
      {
        id: 'imagini',
        title: 'Imagini',
        blocks: [
          {
            type: 'choice',
            id: 'img-acord',
            label: 'Acord imagini',
            by: 'patient',
            stage: 'before',
            required: true,
            options: [
              { id: 'da', label: 'DA', allowsPublishing: true },
              { id: 'nu', label: 'NU' },
            ],
          },
          {
            type: 'field',
            id: 'img-cod',
            label: 'Cod fișier/dosar',
            by: 'doctor',
            stage: 'before',
            prefill: 'document.code',
          },
          {
            type: 'signature',
            id: 'img-pacient',
            label: 'Semnătura pacientului',
            by: 'patient',
            stage: 'before',
          },
          {
            type: 'signature',
            id: 'img-medic',
            label: 'Semnătura medicului',
            by: 'doctor',
            stage: 'before',
          },
        ],
      },
      {
        id: 'consimtamant',
        title: 'Consimțământ',
        blocks: [
          {
            type: 'field',
            id: 'pacient',
            label: 'Pacient',
            by: 'patient',
            stage: 'before',
            prefill: 'patient.name',
            required: true,
          },
          {
            type: 'field',
            id: 'azi',
            label: 'Data',
            by: 'doctor',
            stage: 'before',
            prefill: 'today',
          },
          {
            type: 'choice',
            id: 'decizie',
            label: 'Decizia',
            by: 'patient',
            stage: 'before',
            required: true,
            options: [
              { id: 'acord', label: 'Accept' },
              { id: 'refuz', label: 'Refuz', refuses: true },
            ],
          },
          {
            type: 'choice',
            id: 'alergii',
            label: 'Aveți alergii?',
            by: 'patient',
            stage: 'before',
            options: [
              { id: 'da', label: 'DA' },
              { id: 'nu', label: 'NU' },
            ],
          },
          {
            type: 'field',
            id: 'alergii-detalii',
            label: 'Detalii (medic)',
            by: 'doctor',
            stage: 'before',
            toMedicalNotes: true,
            showIf: { block: 'alergii', option: 'da' },
          },
          {
            type: 'field',
            id: 'istoric',
            label: 'Detalii și tratamente actuale. Alergii, medicamente',
            by: 'patient',
            stage: 'before',
            multiline: true,
            toMedicalNotes: true,
          },
          {
            type: 'field',
            id: 'plan',
            label: 'Plan',
            by: 'doctor',
            stage: 'before',
            required: true,
          },
          {
            type: 'signature',
            id: 'semn-pacient',
            label: 'Semnătura pacientului',
            by: 'patient',
            stage: 'before',
          },
          {
            type: 'signature',
            id: 'semn-medic',
            label: 'Semnătura medicului',
            by: 'doctor',
            stage: 'before',
          },
        ],
      },
      {
        id: 'post',
        title: 'Fișa post procedură',
        blocks: [
          {
            type: 'field',
            id: 'lot',
            label: 'Lot',
            by: 'doctor',
            stage: 'after',
            required: true,
          },
          {
            type: 'field',
            id: 'observatii',
            label: 'Observații',
            by: 'doctor',
            stage: 'after',
            toMedicalNotes: true,
          },
          {
            type: 'signature',
            id: 'post-pacient',
            label: 'Semnătura pacientului',
            by: 'patient',
            stage: 'after',
          },
          {
            type: 'signature',
            id: 'post-medic',
            label: 'Semnătura medicului',
            by: 'doctor',
            stage: 'after',
          },
        ],
      },
    ],
  },
};

describe('consent documents', () => {
  let db: Db;
  let close: () => Promise<void>;
  let app: ReturnType<typeof createCabinetApp>;
  let doctor: Agent;
  let assistant: Agent;
  let otherDoctor: Agent;
  let documents: DocumentsService;
  let patientId: string;
  let templateId: string;
  let actor: { tenantId: string; userId: string; role: 'owner' };
  let pdfs: ConsentPdfService;
  let recommendations: RecommendationsService;
  let patients: PatientsService;
  const mail: CopyEmail[] = [];
  const logged: string[] = [];
  let mailFails = false;

  async function login(email: string): Promise<Agent> {
    const agent = request.agent(app);
    await agent
      .post('/api/auth/google')
      .send({ credential: email })
      .expect(200);
    return agent;
  }

  async function start(patient = patientId): Promise<string> {
    const created = await doctor
      .post(`/api/patients/${patient}/consents`)
      .send({ templateId })
      .expect(201);
    return created.body.data.id;
  }

  const answer = (id: string, stage: string, answers: object) =>
    doctor.put(`/api/consents/${id}/answers`).send({ stage, answers });
  const sign = (agent: Agent, id: string, blockId: string, image?: string) =>
    agent.post(`/api/consents/${id}/signatures`).send({ blockId, image });
  const doctorSign = (agent: Agent, id: string) =>
    agent.post(`/api/consents/${id}/doctor-signature`);

  /** The patient signs both pages of step 1, then the doctor signs once. */
  async function signConsent(
    id: string,
    decision: 'acord' | 'refuz',
    images: 'da' | 'nu' = 'da',
  ) {
    await answer(id, 'before', {
      'img-acord': images,
      decizie: decision,
      plan: '-',
    }).expect(200);
    await sign(doctor, id, 'img-pacient', png('i')).expect(201);
    await sign(doctor, id, 'semn-pacient', png('a')).expect(201);
    return (await doctorSign(doctor, id).expect(201)).body.data;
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
    patients = new PatientsService(db, new PatientCrypto(randomBytes(32)));
    // Saturday 26 Dec 2026, 23:30 in Bucharest.
    documents = new DocumentsService(
      db,
      crypto,
      patients,
      signatures,
      () => new Date('2026-12-26T21:30:00Z'),
    );
    pdfs = new ConsentPdfService(
      db,
      documents,
      new Catalog(db),
      readConsentFonts(join(__dirname, '../../fonts')),
    );
    recommendations = new RecommendationsService(
      db,
      documents,
      readConsentFonts(join(__dirname, '../../fonts')),
    );
    const mailer = {
      send: async (email: CopyEmail) => {
        if (mailFails) throw new Error('brevo_send_failed_500');
        mail.push(email);
      },
    };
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
              mailer,
              (message) => logged.push(message),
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
    const me = (await doctor.get('/api/auth/me')).body.data;
    actor = { tenantId: me.tenantId, userId: me.id, role: 'owner' };
    patientId = (
      await patients.create(actor, {
        lastName: 'Popescu',
        firstName: 'Ioana',
        phone: null,
        email: null,
        birthDate: null,
        address: null,
        medicalNotes: null,
      })
    ).id;
    templateId = (
      await doctor.post('/api/consent-templates').send(form).expect(200)
    ).body.data.id;
  });

  afterAll(() => close());

  it('needs a session', async () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(
      (await request(app).get(`/api/patients/${id}/consents`)).status,
    ).toBe(401);
    expect((await request(app).get(`/api/consents/${id}`)).status).toBe(401);
  });

  it('goes from draft to signed to completed, in order', async () => {
    const id = await start();
    const opened = (await doctor.get(`/api/consents/${id}`)).body.data;
    expect(opened).toMatchObject({
      status: 'draft',
      templateName: 'Formular test',
      version: 1,
      answers: { pacient: 'Popescu Ioana', azi: '26.12.2026' },
      signatures: [],
    });
    // Answers are sealed in the database.
    const [row] = await db.select().from(consentDocuments);
    expect(row.answers).not.toContain('Popescu');

    expect((await doctor.get(`/api/consents/${id}/pdf`)).body.error.code).toBe(
      'consent_not_signed',
    );
    expect(
      (await sign(doctor, id, 'semn-pacient', png('a'))).body.error.code,
    ).toBe('answers_missing');
    expect((await sign(doctor, id, 'semn-pacient')).body.error.code).toBe(
      'invalid_signature',
    );
    expect(
      (await sign(doctor, id, 'semn-pacient', 'data:image/png;base64,x'))
        .status,
    ).toBe(400);
    await answer(id, 'before', { decizie: 'acord' }).expect(200);
    await sign(doctor, id, 'semn-pacient', png('a')).expect(201);
    expect(
      (await sign(doctor, id, 'semn-pacient', png('a'))).body.error.code,
    ).toBe('already_signed');
    // What the patient signed no longer changes; the doctor's part still does.
    expect(
      (await answer(id, 'before', { decizie: 'refuz' })).body.error.code,
    ).toBe('consent_locked');

    // Each page is signed on its own: the image form needs only its answers.
    expect(
      (await sign(doctor, id, 'img-pacient', png('i'))).body.error.code,
    ).toBe('answers_missing');
    await answer(id, 'before', { 'img-acord': 'da' }).expect(200);
    await sign(doctor, id, 'img-pacient', png('i')).expect(201);
    expect(
      (await answer(id, 'before', { 'img-acord': 'nu' })).body.error.code,
    ).toBe('consent_locked');
    // The doctor never signs place by place.
    expect(
      (await sign(doctor, id, 'semn-medic', png('x'))).body.error.code,
    ).toBe('invalid_signature_block');

    expect((await doctorSign(doctor, id)).body.error.code).toBe(
      'answers_missing',
    );
    await answer(id, 'before', { plan: '1 ml, buza superioară' }).expect(200);
    // Only the doctor (owner) signs as the doctor, with her saved signature.
    expect((await doctorSign(assistant, id)).status).toBe(403);
    expect((await doctorSign(doctor, id)).body.error.code).toBe(
      'doctor_signature_missing',
    );
    await doctor
      .put('/api/settings/signature')
      .send({ image: png('medic') })
      .expect(200);
    const signed = await doctorSign(doctor, id).expect(201);
    expect(signed.body.data.status).toBe('signed');
    expect(signed.body.data.signedAt).toBe('2026-12-26T21:30:00.000Z');

    // Before-procedure answers are closed; the post sheet opens.
    expect(
      (await answer(id, 'before', { plan: 'altul' })).body.error.code,
    ).toBe('consent_locked');
    expect((await doctorSign(doctor, id)).body.error.code).toBe(
      'answers_missing',
    );
    await answer(id, 'after', { lot: 'L-123' }).expect(200);
    expect((await doctorSign(doctor, id)).body.error.code).toBe(
      'patient_signature_missing',
    );
    await sign(assistant, id, 'post-pacient', png('b')).expect(201);
    const completed = await doctorSign(doctor, id).expect(201);
    expect(completed.body.data).toMatchObject({
      status: 'completed',
      completedAt: '2026-12-26T21:30:00.000Z',
    });
    expect(
      completed.body.data.signatures
        .map((s: { blockId: string }) => s.blockId)
        .sort(),
    ).toEqual([
      'img-medic',
      'img-pacient',
      'post-medic',
      'post-pacient',
      'semn-medic',
      'semn-pacient',
    ]);
    expect((await answer(id, 'after', { lot: 'x' })).body.error.code).toBe(
      'consent_locked',
    );
    expect(
      (await sign(doctor, id, 'post-pacient', png('c'))).body.error.code,
    ).toBe('consent_locked');

    // The doctor's signature is a copy: changing the saved one later
    // leaves the signed document as it was.
    await doctor
      .put('/api/settings/signature')
      .send({ image: png('nou') })
      .expect(200);
    const images = await documents.signatureImages(actor, id);
    // One action put her signature on every doctor place of step 1.
    expect(images?.get('semn-medic')).toBe(png('medic'));
    expect(images?.get('img-medic')).toBe(png('medic'));
    expect(images?.get('post-pacient')).toBe(png('b'));
    const sealed = await db.select().from(consentSignatures);
    expect(sealed.every((s) => s.image.startsWith('v1.'))).toBe(true);

    const history = await new AuditRepository(db).history(
      actor.tenantId,
      'consent',
      id,
    );
    expect(history.map((h) => h.action).slice(0, 2)).toEqual([
      'create',
      'read',
    ]);
    await doctor.delete(`/api/consents/${id}`).expect(409);

    const pdf = await doctor
      .get(`/api/consents/${id}/pdf`)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toBe(
      `inline; filename="consimtamant-${id}.pdf"`,
    );
    // Framed only by the app's own viewer page.
    expect(pdf.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(pdf.headers['content-security-policy']).toBe(
      "frame-ancestors 'self'",
    );
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    const exported = await new AuditRepository(db).history(
      actor.tenantId,
      'consent',
      id,
    );
    expect(exported.at(-1)?.action).toBe('export');
    const post = await doctor
      .get(`/api/consents/${id}/pdf?part=post`)
      .expect(200);
    expect(post.headers['content-disposition']).toBe(
      `inline; filename="fisa-post-procedura-${id}.pdf"`,
    );
    await doctor
      .get('/api/consents/00000000-0000-4000-8000-000000000001/pdf')
      .expect(404);
  });

  it('ends at refused when the patient refuses', async () => {
    const id = await start();
    expect((await signConsent(id, 'refuz')).status).toBe('refused');
    await doctor.get(`/api/consents/${id}/pdf`).expect(200);
    expect(
      (await doctor.get(`/api/consents/${id}/pdf?part=post`)).body.error.code,
    ).toBe('post_not_signed');
    expect((await answer(id, 'after', { lot: 'x' })).body.error.code).toBe(
      'consent_locked',
    );
  });

  it('lists the patient forms and discards an unsigned draft', async () => {
    const id = await start();
    const list = await doctor
      .get(`/api/patients/${patientId}/consents`)
      .expect(200);
    expect(list.body.data[0]).toMatchObject({ id, status: 'draft' });
    expect(list.body.data).toHaveLength(3);
    await doctor.delete(`/api/consents/${id}`).expect(204);
    await doctor.get(`/api/consents/${id}`).expect(404);
    await doctor.delete(`/api/consents/${id}`).expect(404);
  });

  it('refuses bad input and unknown forms', async () => {
    const id = await start();
    expect(
      (await doctor.put(`/api/consents/${id}/answers`).send({ stage: 'x' }))
        .body.error.code,
    ).toBe('invalid_stage');
    expect(
      (await answer(id, 'before', { necunoscut: 'x' })).body.error.code,
    ).toBe('invalid_answers');
    expect((await answer(id, 'after', { lot: 'x' })).body.error.code).toBe(
      'consent_locked',
    );
    expect((await sign(doctor, id, 'nu-exista')).body.error.code).toBe(
      'invalid_signature_block',
    );
    expect(
      (await doctor.post(`/api/consents/${id}/signatures`).send({})).body.error
        .code,
    ).toBe('invalid_signature_block');
    const missing = '00000000-0000-4000-8000-000000000001';
    expect(
      (
        await doctor
          .post(`/api/patients/${patientId}/consents`)
          .send({ templateId: 'x' })
      ).body.error.code,
    ).toBe('template_not_found');
    expect(
      (
        await doctor
          .post(`/api/patients/${patientId}/consents`)
          .send({ templateId: missing })
      ).body.error.code,
    ).toBe('template_not_found');
    await doctor
      .post(`/api/patients/${missing}/consents`)
      .send({ templateId })
      .expect(404);
    await doctor.get(`/api/patients/${missing}/consents`).expect(404);
    await doctor.get('/api/consents/abc').expect(404);
    await answer(missing, 'before', {}).expect(404);
    await sign(doctor, missing, 'semn-pacient', png('a')).expect(404);
    expect(await documents.signatureImages(actor, missing)).toBeNull();

    // A hidden form starts no new documents.
    await doctor
      .put(`/api/consent-templates/${templateId}/active`)
      .send({ active: false })
      .expect(200);
    expect(
      (
        await doctor
          .post(`/api/patients/${patientId}/consents`)
          .send({ templateId })
      ).body.error.code,
    ).toBe('template_not_found');
    await doctor
      .put(`/api/consent-templates/${templateId}/active`)
      .send({ active: true })
      .expect(200);
  });

  it("never shows another practice's documents", async () => {
    const id = await start();
    await otherDoctor.get(`/api/consents/${id}`).expect(404);
    await otherDoctor.get(`/api/patients/${patientId}/consents`).expect(404);
    await otherDoctor
      .put(`/api/consents/${id}/answers`)
      .send({ stage: 'before', answers: {} })
      .expect(404);
    await otherDoctor.delete(`/api/consents/${id}`).expect(404);
    await otherDoctor
      .post(`/api/patients/${patientId}/consents`)
      .send({ templateId })
      .expect(404);
  });

  it('sends the copy once the post sheet is signed, never on refusal', async () => {
    const copy = (id: string, email: unknown) =>
      doctor.put(`/api/consents/${id}/copy`).send({ email });
    const send = (id: string) => doctor.post(`/api/consents/${id}/copy/send`);
    const complete = async (id: string) => {
      await signConsent(id, 'acord');
      await answer(id, 'after', { lot: 'L-1' }).expect(200);
      await sign(doctor, id, 'post-pacient', png('p')).expect(201);
      return (await doctorSign(doctor, id).expect(201)).body.data;
    };

    await new Catalog(db).setProfile(actor.tenantId, {
      ...EMPTY_PRACTICE_PROFILE,
      brandName: 'Clinica Exemplu by Dr. Maria',
      contactEmail: 'contact@example.com',
    });
    // Confirmed on the tablet, then sent by the doctor's last signature.
    const first = await start();
    expect((await copy(first, 'nu-e-adresa')).body.error.code).toBe(
      'invalid_email',
    );
    const asked = await copy(first, ' Pacient@Example.COM ').expect(200);
    expect(asked.body.data).toMatchObject({
      copyEmail: 'pacient@example.com',
      copySentAt: null,
    });
    const [row] = await db
      .select({ copyEmail: consentDocuments.copyEmail })
      .from(consentDocuments)
      .where(eq(consentDocuments.id, first));
    expect(row.copyEmail?.startsWith('v1.')).toBe(true);
    expect((await send(first)).body.error.code).toBe('consent_not_final');
    const ended = await complete(first);
    expect(ended.copySentAt).toBe('2026-12-26T21:30:00.000Z');
    expect(mail).toHaveLength(1);
    const [email] = mail;
    expect(email.to).toBe('pacient@example.com');
    // Greeted by first name; brand and contact from the practice profile.
    expect(email.subject).toBe(
      'Documentele vizitei din 26.12.2026 · Clinica Exemplu by Dr. Maria',
    );
    expect(email.text).toContain('Bună ziua, Ioana,');
    expect(email.text).toContain('vizitei dumneavoastră din 26.12.2026');
    expect(email.text).toContain('contact@example.com');
    expect(email.html).toContain('Clinica Exemplu</div>');
    // One e-mail, two files: the consent and the post-procedure sheet.
    expect(email.attachments.map((a) => a.name)).toEqual([
      'consimtamant-26.12.2026.pdf',
      'fisa-post-procedura-26.12.2026.pdf',
    ]);
    for (const file of email.attachments)
      expect(Buffer.from(file.content).subarray(0, 5).toString()).toBe('%PDF-');
    // No medical data in the message: no last name, not the form.
    expect(email.text).not.toMatch(/Popescu|Formular test/i);
    expect((await send(first)).body.error.code).toBe('copy_already_sent');
    expect((await copy(first, null)).body.error.code).toBe('copy_already_sent');

    // A refusal means no procedure: nothing is sent, even with an address.
    const refused = await start();
    await copy(refused, 'pacient@example.com').expect(200);
    expect((await signConsent(refused, 'refuz')).copySentAt).toBeNull();
    expect((await send(refused)).body.error.code).toBe('consent_not_final');
    expect(mail).toHaveLength(1);

    // A failed send leaves it unsent, logged by id, to try again.
    const second = await start();
    await copy(second, 'pacient@example.com').expect(200);
    mailFails = true;
    expect((await complete(second)).copySentAt).toBeNull();
    expect(logged).toEqual([`consent copy ${second}: brevo_send_failed_500`]);
    expect((await send(second)).body.error.code).toBe('copy_send_failed');
    mailFails = false;
    expect(
      (await send(second).expect(200)).body.data.copySentAt,
    ).not.toBeNull();

    // No address, no copy; and nothing for another practice.
    const third = await start();
    await complete(third);
    expect((await send(third)).body.error.code).toBe('copy_email_missing');
    await otherDoctor
      .put(`/api/consents/${third}/copy`)
      .send({ email: null })
      .expect(404);
    await otherDoctor.post(`/api/consents/${third}/copy/send`).expect(404);
    await otherDoctor
      .post(`/api/consents/${third}/doctor-signature`)
      .expect(404);
    expect(mail).toHaveLength(2);

    // Without a mail provider it says so, and signing still works.
    const offline = new ConsentCopyService(
      documents,
      pdfs,
      recommendations,
      new Catalog(db),
      null,
      () => undefined,
    );
    const fourth = await start();
    await copy(fourth, 'pacient@example.com').expect(200);
    mailFails = true;
    const final = await complete(fourth);
    mailFails = false;
    expect(await offline.sendIfReady(actor, final)).toBe(final);
    await expect(offline.send(actor, fourth)).rejects.toMatchObject({
      code: 'mail_not_configured',
    });
  });

  it('tells from the newest signed form whether images may be published', async () => {
    const other = (
      await patients.create(actor, {
        lastName: 'Ionescu',
        firstName: 'Maria',
        phone: null,
        email: null,
        birthDate: null,
        address: null,
        medicalNotes: null,
      })
    ).id;
    const consent = () =>
      doctor.get(`/api/patients/${other}/image-consent`).expect(200);
    expect((await consent()).body.data).toBeNull();
    const first = await start(other);
    await answer(first, 'before', { 'img-acord': 'nu' }).expect(200);
    // A draft does not count yet.
    expect((await consent()).body.data).toBeNull();
    await signConsent(first, 'acord', 'nu');
    expect((await consent()).body.data).toMatchObject({
      allowed: false,
      documentId: first,
      templateName: 'Formular test',
    });
    const second = await start(other);
    await signConsent(second, 'refuz', 'da');
    const latest = (await consent()).body.data;
    expect(latest).toMatchObject({ allowed: true, documentId: second });
    expect(new Date(latest.signedAt).toISOString()).toBe(latest.signedAt);
    const history = await new AuditRepository(db).history(
      actor.tenantId,
      'consent',
      second,
    );
    expect(history.map((h) => h.action)).toContain('read');
    await otherDoctor.get(`/api/patients/${other}/image-consent`).expect(404);
    await doctor.get('/api/patients/abc/image-consent').expect(404);
    expect(
      (await request(app).get(`/api/patients/${other}/image-consent`)).status,
    ).toBe(401);
  });

  it('copies the marked answers into the medical notes, newest on top', async () => {
    const id = (
      await patients.create(actor, {
        lastName: 'Marin',
        firstName: 'Elena',
        phone: null,
        email: null,
        birthDate: null,
        address: null,
        medicalNotes: 'Scris de medic: tensiune ușor crescută',
      })
    ).id;
    const notes = async () => (await patients.get(actor, id))?.medicalNotes;

    const first = await start(id);
    await answer(first, 'before', {
      alergii: 'da',
      'alergii-detalii': 'Alergie la lidocaină',
      istoric: 'Fără tratamente.',
    }).expect(200);
    // Nothing is copied before the stage is signed.
    expect(await notes()).toBe('Scris de medic: tensiune ușor crescută');
    await signConsent(first, 'acord');
    expect(await notes()).toBe(
      '26.12.2026\nAlergie la lidocaină\nFără tratamente.\n\n' +
        'Scris de medic: tensiune ușor crescută',
    );
    await answer(first, 'after', {
      lot: 'L-1',
      observatii: 'Fără incidente',
    }).expect(200);
    await sign(doctor, first, 'post-pacient', png('p')).expect(201);
    await doctorSign(doctor, first).expect(201);
    const afterFirst = await notes();
    expect(afterFirst).toBe(
      '26.12.2026\nFără incidente\n\n26.12.2026\nAlergie la lidocaină\n' +
        'Fără tratamente.\n\nScris de medic: tensiune ușor crescută',
    );

    // A second form: the same texts are not repeated, and details left
    // under a "DA" changed to "NU" do not count.
    const second = await start(id);
    await answer(second, 'before', {
      alergii: 'da',
      'alergii-detalii': 'Alergie la penicilină',
      istoric: 'Fără tratamente.',
    }).expect(200);
    await answer(second, 'before', { alergii: 'nu' }).expect(200);
    await signConsent(second, 'acord');
    expect(await notes()).toBe(afterFirst);
    // A refusal still counts.
    const third = await start(id);
    await answer(third, 'before', { istoric: 'Acum: alergie și la latex' });
    await signConsent(third, 'refuz');
    expect(await notes()).toBe(
      `26.12.2026\nAcum: alergie și la latex\n\n${afterFirst}`,
    );
    // Stored encrypted, like the rest of the record.
    expect(JSON.stringify(await db.select().from(patientsTable))).not.toContain(
      'latex',
    );
  });

  it('gives every form a code that nobody can change', async () => {
    const other = await patients.create(actor, {
      lastName: 'Ionescu',
      firstName: 'Maria',
      phone: null,
      email: null,
      birthDate: null,
      address: null,
      medicalNotes: null,
    });
    const first = await start(other.id);
    const second = await start(other.id);
    const code = (n: number) =>
      `P${String(other.number).padStart(4, '0')}-0${n}`;
    const opened = (await doctor.get(`/api/consents/${first}`)).body.data;
    expect(opened.code).toBe(code(1));
    expect(opened.answers['img-cod']).toBe(code(1));
    expect((await doctor.get(`/api/consents/${second}`)).body.data.code).toBe(
      code(2),
    );
    const list = (await doctor.get(`/api/patients/${other.id}/consents`)).body
      .data;
    expect(list.map((d: { code: string }) => d.code)).toEqual([
      code(2),
      code(1),
    ]);
    expect(
      (await answer(first, 'before', { 'img-cod': 'P9999-99' })).body.error
        .code,
    ).toBe('invalid_answers');
    expect(
      (await doctor.get(`/api/consents/${first}`)).body.data.answers['img-cod'],
    ).toBe(code(1));
  });

  it("sends the form's own recommendations sheet with the two PDFs", async () => {
    const tiny = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64',
    );
    const jpeg = Buffer.from(
      '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAMAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDuqKKKRR//2Q==',
      'base64',
    );
    const image = `/api/consent-templates/${templateId}/recommendations/image`;
    const put = (agent: Agent, type: string, data: Buffer) =>
      agent.put(image).set('Content-Type', type).send(data);
    const info = () =>
      doctor.get(`/api/consent-templates/${templateId}/recommendations`);

    // The form has neither a layout nor a picture yet.
    expect((await info().expect(200)).body.data).toEqual({
      layout: false,
      image: null,
    });
    await doctor.get(image).expect(404);
    // A layout comes with the form (a new version), the picture apart.
    await doctor
      .post('/api/consent-templates')
      .send({
        ...form,
        body: {
          ...form.body,
          recommendations: {
            width: 100,
            height: 150,
            fields: [
              { value: 'patient.name', x: 10, y: 120, width: 40 },
              { value: 'document.date', x: 10, y: 125, width: 40 },
              { value: 'document.code', x: 10, y: 130, width: 40 },
              { block: 'lot', x: 10, y: 135, width: 40 },
              { block: 'observatii', x: 10, y: 140, width: 20 },
              { block: 'decizie', x: 10, y: 145, width: 40 },
            ],
            signature: {
              block: 'post-medic',
              x: 60,
              y: 120,
              width: 30,
              height: 20,
            },
          },
        },
      })
      .expect(200);
    expect((await put(doctor, 'image/webp', tiny)).body.error.code).toBe(
      'invalid_image_type',
    );
    expect(
      (await put(doctor, 'image/png', Buffer.from('not a picture'))).body.error
        .code,
    ).toBe('invalid_image');
    expect((await doctor.put(image).send({ image: 'x' })).body.error.code).toBe(
      'invalid_image_type',
    );
    expect(
      (await put(doctor, 'image/png', Buffer.alloc(6 * 1024 * 1024))).status,
    ).toBe(413);
    expect((await put(otherDoctor, 'image/png', tiny)).status).toBe(404);
    const saved = await put(doctor, 'image/jpeg', jpeg).expect(200);
    expect(saved.body.data).toMatchObject({
      contentType: 'image/jpeg',
      sizeBytes: jpeg.length,
    });
    // Replaced by a PNG; assistants may too, as for the forms.
    await put(assistant, 'image/png', tiny).expect(200);
    const shown = await doctor.get(image).expect(200);
    expect(shown.headers['content-type']).toBe('image/png');
    expect(Buffer.from(shown.body).equals(tiny)).toBe(true);
    expect((await info()).body.data).toMatchObject({
      layout: true,
      image: { contentType: 'image/png', sizeBytes: tiny.length },
    });
    await otherDoctor.get(image).expect(404);

    // Completed with an address: three files in one e-mail.
    const id = await start();
    expect(
      (await doctor.get(`/api/consents/${id}/pdf?part=recommendations`)).body
        .error.code,
    ).toBe('post_not_signed');
    await doctor
      .put(`/api/consents/${id}/copy`)
      .send({ email: 'pacient@example.com' })
      .expect(200);
    await signConsent(id, 'acord');
    await answer(id, 'after', {
      lot: 'L-7',
      observatii: 'O observație foarte lungă care nu încape pe linie. '.repeat(
        5,
      ),
    }).expect(200);
    await sign(doctor, id, 'post-pacient', png('p')).expect(201);
    const before = mail.length;
    await doctorSign(doctor, id).expect(201);
    const email = mail[before];
    expect(email.attachments.map((a) => a.name)).toEqual([
      'consimtamant-26.12.2026.pdf',
      'fisa-post-procedura-26.12.2026.pdf',
      'recomandari-26.12.2026.pdf',
    ]);
    expect(email.text).toContain('* Fișa cu recomandări după procedură');
    const sheet = await doctor
      .get(`/api/consents/${id}/pdf?part=recommendations`)
      .expect(200);
    expect(sheet.headers['content-disposition']).toBe(
      `inline; filename="recomandari-${id}.pdf"`,
    );
    await otherDoctor
      .get(`/api/consents/${id}/pdf?part=recommendations`)
      .expect(404);

    const listed = async () =>
      (
        (await doctor.get(`/api/patients/${patientId}/consents`)).body.data as {
          id: string;
          hasRecommendations: boolean;
        }[]
      ).find((d) => d.id === id)?.hasRecommendations;
    expect(await listed()).toBe(true);

    // Without the picture, nothing more is sent and there is no sheet.
    await otherDoctor.delete(image).expect(404);
    await doctor.delete(image).expect(204);
    expect(await listed()).toBe(false);
    await doctor
      .get(`/api/consents/${id}/pdf?part=recommendations`)
      .expect(404);
    expect(
      await recommendations.render(
        actor,
        '00000000-0000-4000-8000-000000000009',
      ),
    ).toBeNull();
    // A form version without a layout has no sheet either.
    const older = await start();
    expect(await documents.get(actor, older)).toMatchObject({ version: 2 });
  });

  it('leaves the notes of an unknown patient alone', async () => {
    expect(
      await patients.changeMedicalNotes(
        actor,
        '00000000-0000-4000-8000-000000000009',
        () => 'x',
      ),
    ).toBe(false);
  });
});
