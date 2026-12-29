import {
  AppointmentsService,
  createAppointmentsRouter,
  createRecallsRouter,
  RecallsService,
} from '@org/cabinet-api-appointments';
import {
  AuthService,
  createAuthRouter,
  createGoogleVerifier,
  createRequireUser,
  parseAllowedUsers,
  PasskeysService,
  readPasskeyConfig,
} from '@org/cabinet-api-auth';
import { Catalog, createCatalogRouter } from '@org/cabinet-api-catalog';
import {
  ConsentCrypto,
  createConsentsRouter,
  ConsentCopyService,
  RecommendationsService,
  ConsentPdfService,
  DocumentsService,
  readConsentFonts,
  SignaturesService,
  TemplatesService,
} from '@org/cabinet-api-consents';
import {
  createMoneyRouter,
  MoneyService,
  ReportsService,
} from '@org/cabinet-api-money';
import {
  createPhotosRouter,
  GcsPhotoStorage,
  PhotosService,
} from '@org/cabinet-api-photos';
import { Storage } from '@google-cloud/storage';
import { createCabinetApp, describeError } from '@org/cabinet-api-core';
import { connectDb, readDbConfig } from '@org/cabinet-api-data';
import {
  createDigestRouter,
  createMailer,
  DigestService,
} from '@org/cabinet-api-digest';
import {
  createPatientsRouter,
  PatientCrypto,
  PatientsService,
  readDataKey,
} from '@org/cabinet-api-patients';
import type { Router } from 'express';
import { join } from 'node:path';

const host = process.env.HOST ?? 'localhost';
const port = process.env.PORT ? Number(process.env.PORT) : 3334;

async function start() {
  const mounts: ((api: Router) => void)[] = [];

  // Without database settings the API starts with the health check only.
  const dbConfig = readDbConfig(process.env);
  if (dbConfig) {
    const connection = await connectDb(dbConfig);
    await connection.migrate(join(__dirname, 'migrations'));

    const dataKey = readDataKey(process.env.CABINET_DATA_KEY);
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) throw new Error('GOOGLE_CLIENT_ID is required');
    const auth = new AuthService(connection.db, createGoogleVerifier(clientId));
    const practiceName = process.env.CABINET_PRACTICE_NAME ?? 'Cabinet';
    await auth.ensureSetup({
      practiceName,
      users: parseAllowedUsers(process.env.CABINET_USERS),
    });
    // Fingerprint / Face ID login works only on WEBAUTHN_ORIGIN, the exact
    // address the app is served from; unset = Google login only.
    const passkeyConfig = readPasskeyConfig(
      process.env.WEBAUTHN_ORIGIN,
      practiceName,
    );
    const passkeys = passkeyConfig
      ? new PasskeysService(connection.db, auth, passkeyConfig)
      : null;
    const httpOptions = {
      secureCookies: process.env.NODE_ENV === 'production',
    };
    mounts.push((api) =>
      api.use(
        createAuthRouter(auth, {
          ...httpOptions,
          googleClientId: clientId,
          passkeys,
        }),
      ),
    );
    const requireUser = createRequireUser(auth, httpOptions);
    const catalog = new Catalog(connection.db);
    mounts.push((api) => api.use(createCatalogRouter(catalog, requireUser)));
    // Clinical photos: a private bucket, reached through signed links.
    // Without PHOTOS_BUCKET the routes answer photos_unavailable.
    const photosBucket = process.env.PHOTOS_BUCKET;
    const photoStorage = photosBucket
      ? new GcsPhotoStorage(new Storage().bucket(photosBucket))
      : null;
    const patientsService = new PatientsService(
      connection.db,
      new PatientCrypto(dataKey),
      // Deleting a patient removes the photo files too.
      photoStorage
        ? async (paths) => {
            for (const path of paths) await photoStorage.remove(path);
          }
        : undefined,
    );
    mounts.push((api) =>
      api.use(createPatientsRouter(patientsService, requireUser)),
    );
    const appointmentsService = new AppointmentsService(
      connection.db,
      patientsService,
    );
    mounts.push((api) =>
      api.use(createAppointmentsRouter(appointmentsService, requireUser)),
    );
    const recallsService = new RecallsService(connection.db, patientsService);
    mounts.push((api) =>
      api.use(createRecallsRouter(recallsService, requireUser)),
    );
    const moneyService = new MoneyService(connection.db);
    mounts.push((api) =>
      api.use(
        createMoneyRouter(
          moneyService,
          requireUser,
          new ReportsService(connection.db, moneyService),
        ),
      ),
    );
    const photos = photoStorage
      ? new PhotosService(connection.db, patientsService, photoStorage)
      : null;
    mounts.push((api) => api.use(createPhotosRouter(photos, requireUser)));

    // Brevo, for the evening e-mail and the patients' signed copies.
    const mailer = createMailer(process.env);
    const logError = (message: string) => console.error(`[ error ] ${message}`);

    // Consent forms: each user's signature, sealed with CABINET_DATA_KEY.
    const consentCrypto = new ConsentCrypto(dataKey);
    const signatures = new SignaturesService(connection.db, consentCrypto);
    const consentDocuments = new DocumentsService(
      connection.db,
      consentCrypto,
      patientsService,
      signatures,
    );
    const consentFonts = readConsentFonts(join(__dirname, 'fonts'));
    const consentPdfs = new ConsentPdfService(
      connection.db,
      consentDocuments,
      catalog,
      consentFonts,
    );
    const recommendations = new RecommendationsService(
      connection.db,
      consentDocuments,
      consentFonts,
    );
    mounts.push((api) =>
      api.use(
        createConsentsRouter(
          signatures,
          new TemplatesService(connection.db),
          consentDocuments,
          consentPdfs,
          new ConsentCopyService(
            consentDocuments,
            consentPdfs,
            recommendations,
            catalog,
            mailer,
            logError,
          ),
          recommendations,
          requireUser,
        ),
      ),
    );

    // The 22:00 e-mail: Brevo sends it, Cloud Scheduler calls it with an
    // OIDC token for DIGEST_AUDIENCE (this service's URL) signed as
    // DIGEST_SERVICE_ACCOUNT. Missing settings leave the trigger off.
    const audience = process.env.DIGEST_AUDIENCE;
    const serviceAccount = process.env.DIGEST_SERVICE_ACCOUNT;
    const scheduler =
      mailer && audience && serviceAccount
        ? { verifier: createGoogleVerifier(audience), serviceAccount }
        : null;
    const digest = new DigestService(
      connection.db,
      mailer ?? {
        send: () => Promise.reject(new Error('mail_not_configured')),
      },
      logError,
      (tenantId, day) => recallsService.dueCount(tenantId, day),
    );
    mounts.push((api) =>
      api.use(createDigestRouter(digest, requireUser, scheduler)),
    );
  }

  const app = createCabinetApp({
    mount: (api) => mounts.forEach((mount) => mount(api)),
    // In the container image the app build sits next to main.js.
    appDir: join(__dirname, 'app'),
  });
  app.listen(port, host, () => {
    console.log(`[ ready ] http://${host}:${port}`);
  });
}

start().catch((err: unknown) => {
  console.error('[ error ] API failed to start:', describeError(err));
  process.exit(1);
});
