import {
  bigint,
  bigserial,
  date,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/**
 * A practice (one doctor's cabinet). Every business row belongs to one, so a
 * second doctor can be added later without mixing data.
 */
export const tenants = pgTable('tenants', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  /** Where the 22:00 e-mail with tomorrow's agenda goes; null = not sent. */
  digestEmail: text('digest_email'),
  /** The doctor can pause the evening e-mail and keep the address. */
  digestEnabled: boolean('digest_enabled').notNull().default(true),
  /** Practice profile printed on consent forms (company and doctor). */
  legalName: text('legal_name'),
  taxId: text('tax_id'),
  tradeRegister: text('trade_register'),
  legalAddress: text('legal_address'),
  phone: text('phone'),
  doctorName: text('doctor_name'),
  doctorTitle: text('doctor_title'),
  /** The patient e-mail after a procedure: brand, contact, sign-off. */
  brandName: text('brand_name'),
  contactEmail: text('contact_email'),
  signOffName: text('sign_off_name'),
  /**
   * The number the next new patient gets. Only ever grows, so a deleted
   * patient's number is never given to someone else.
   */
  nextPatientNumber: integer('next_patient_number').notNull().default(1),
  createdAt: createdAt(),
});

/**
 * Who did what to which record, and when. IDs only, never personal data:
 * every read of a medical record, photo or export is written here.
 */
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    actorId: uuid('actor_id').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('audit_log_entity_idx').on(t.tenantId, t.entityType, t.entityId),
  ],
);

/** Owner = the doctor; admin = her assistant. Both have full access. */
export const userRole = pgEnum('user_role', ['owner', 'admin']);

export const userStatus = pgEnum('user_status', ['active', 'disabled']);

/**
 * People who may log in, by their Google account. Only addresses listed here
 * get a session: Google proves who someone is, this table decides who enters.
 */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    role: userRole('role').notNull(),
    /** Stored lowercase; matched against the verified Google e-mail. */
    email: text('email').notNull().unique(),
    /** The name Google gives at the first login; shown in the app. */
    name: text('name'),
    status: userStatus('status').notNull().default('active'),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('users_tenant_idx').on(t.tenantId)],
);

/** Login sessions. Only a SHA-256 of the cookie token is stored. */
export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

const tenantId = () =>
  uuid('tenant_id')
    .notNull()
    .references(() => tenants.id);

/** A place where the doctor works: a partner clinic or her own practice. */
export const locations = pgTable(
  'locations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    address: text('address'),
    mapsUrl: text('maps_url'),
    color: text('color').notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index('locations_tenant_idx').on(t.tenantId)],
);

export const practiceLine = pgEnum('practice_line', ['surgery', 'aesthetic']);

/** What the doctor does: line of work, usual length, price and follow-up. */
export const procedures = pgTable(
  'procedures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    line: practiceLine('line').notNull(),
    durationMin: integer('duration_min').notNull(),
    priceBani: integer('price_bani'),
    recallDays: integer('recall_days'),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    index('procedures_tenant_idx').on(t.tenantId),
    check('procedures_duration_positive', sql`${t.durationMin} > 0`),
  ],
);

/**
 * Patients. Every personal field lives in `data`, encrypted by the API
 * (AES-256-GCM, bound to tenant and row): a database dump or backup
 * shows no names or medical data. `search` holds keyed hashes (HMAC) of
 * name prefixes and the phone, so search works without the plain text.
 */
export const patients = pgTable(
  'patients',
  {
    id: uuid('id').primaryKey(),
    tenantId: tenantId(),
    /** The patient's number in the practice, from tenants.next_patient_number. */
    number: integer('number').notNull(),
    data: text('data').notNull(),
    search: text('search')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('patients_tenant_idx').on(t.tenantId, t.updatedAt),
    uniqueIndex('patients_number_idx').on(t.tenantId, t.number),
    index('patients_search_idx').using('gin', t.search),
  ],
);

export const appointmentStatus = pgEnum('appointment_status', [
  'scheduled',
  'done',
  'cancelled',
  'no_show',
]);

/**
 * The agenda. No personal data here: the patient is only referenced, and
 * the evening e-mail reads procedure and location, never the patient.
 */
export const appointments = pgTable(
  'appointments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id),
    procedureId: uuid('procedure_id').references(() => procedures.id),
    patientId: uuid('patient_id').references(() => patients.id),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    status: appointmentStatus('status').notNull().default('scheduled'),
    /** Set when the recall that follows this visit was dealt with by hand. */
    recallDismissedAt: timestamp('recall_dismissed_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('appointments_tenant_starts_idx').on(t.tenantId, t.startsAt),
    index('appointments_patient_idx').on(t.patientId),
    check('appointments_ends_after_start', sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

/**
 * One row per practice and day whose e-mail went out, so a retried
 * scheduler call never sends the same agenda twice.
 */
export const digestRuns = pgTable(
  'digest_runs',
  {
    tenantId: tenantId(),
    day: date('day', { mode: 'string' }).notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.day] })],
);

/**
 * Kinds of expenses (consumables, transport, ...). The practice adds its
 * own; a kind in use is deactivated, never deleted.
 */
export const expenseCategories = pgTable(
  'expense_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('expense_categories_tenant_name_idx').on(
      t.tenantId,
      sql`lower(${t.name})`,
    ),
  ],
);

export const moneyKind = pgEnum('money_kind', ['income', 'expense']);

/**
 * The internal money register (no invoices): what the doctor collected,
 * per line of work, and what she spent, per kind. `occurred_at` is set by
 * the server when the entry is saved.
 */
export const moneyEntries = pgTable(
  'money_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    kind: moneyKind('kind').notNull(),
    line: practiceLine('line'),
    categoryId: uuid('category_id').references(() => expenseCategories.id),
    amountBani: integer('amount_bani').notNull(),
    note: text('note'),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index('money_entries_tenant_occurred_idx').on(t.tenantId, t.occurredAt),
    check('money_entries_amount_positive', sql`${t.amountBani} > 0`),
    check(
      'money_entries_kind_fields',
      sql`(${t.kind} = 'income' and ${t.line} is not null and ${t.categoryId} is null) or (${t.kind} = 'expense' and ${t.categoryId} is not null and ${t.line} is null)`,
    ),
  ],
);

export const photoStatus = pgEnum('photo_status', ['pending', 'ready']);

/**
 * Clinical photos of a patient. The image itself lives in a private
 * Cloud Storage bucket under ids only (tenant/patient/photo); this row
 * holds no personal data. `pending` until the browser's upload is checked.
 */
export const patientPhotos = pgTable(
  'patient_photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id),
    objectPath: text('object_path').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    status: photoStatus('status').notNull().default('pending'),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index('patient_photos_patient_idx').on(
      t.tenantId,
      t.patientId,
      t.createdAt,
    ),
  ],
);

/**
 * A user's own handwritten signature, drawn once in Settings and placed on
 * the consent forms they sign. The PNG is stored encrypted; only its owner
 * may set or remove it.
 */
export const userSignatures = pgTable('user_signatures', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  tenantId: tenantId(),
  /** AES-256-GCM blob of the PNG data URL, bound to tenant and user. */
  image: text('image').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * A consent form of the practice (e.g. one per procedure). Its texts live
 * in versions; the key stays the same across versions.
 */
export const consentTemplates = pgTable(
  'consent_templates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    key: text('key').notNull(),
    name: text('name').notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('consent_templates_tenant_key_idx').on(t.tenantId, t.key),
  ],
);

/**
 * One published version of a form. Never changed once written: a signed
 * document points at the exact version its patient read.
 */
export const consentTemplateVersions = pgTable(
  'consent_template_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    templateId: uuid('template_id')
      .notNull()
      .references(() => consentTemplates.id),
    version: integer('version').notNull(),
    /** The form's sections and blocks (ConsentTemplateBody). */
    body: jsonb('body').notNull(),
    /** SHA-256 (hex) of the canonical JSON of `body`. */
    sha256: text('sha256').notNull(),
    createdBy: uuid('created_by').references(() => users.id),
    publishedAt: timestamp('published_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('consent_template_versions_template_version_idx').on(
      t.templateId,
      t.version,
    ),
  ],
);

/**
 * The picture of a form's recommendations sheet (the practice's own
 * design, no patient data), sent with the signed forms. Where the details
 * go on it is in the form's versions (body.recommendations).
 */
export const consentRecommendationImages = pgTable(
  'consent_recommendation_images',
  {
    templateId: uuid('template_id')
      .primaryKey()
      .references(() => consentTemplates.id),
    tenantId: tenantId(),
    contentType: text('content_type').notNull(),
    /** The file, base64. */
    data: text('data').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    updatedBy: uuid('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
);

export const consentStatus = pgEnum('consent_status', [
  'draft',
  'signed',
  'refused',
  'completed',
]);

/**
 * A consent form filled for one patient, on one version of a template.
 * Answers are personal and medical: sealed by the API (AES-256-GCM, bound
 * to tenant and row), never stored in plain text.
 */
export const consentDocuments = pgTable(
  'consent_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id),
    templateVersionId: uuid('template_version_id')
      .notNull()
      .references(() => consentTemplateVersions.id),
    /** Which of the patient's forms this is (1, 2, 3…), for its code. */
    sequence: integer('sequence').notNull(),
    status: consentStatus('status').notNull().default('draft'),
    answers: text('answers').notNull(),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: createdAt(),
    signedAt: timestamp('signed_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    /** Where the patient asked for the signed copy (sealed); null: no copy. */
    copyEmail: text('copy_email'),
    copySentAt: timestamp('copy_sent_at', { withTimezone: true }),
  },
  (t) => [
    index('consent_documents_patient_idx').on(
      t.tenantId,
      t.patientId,
      t.createdAt,
    ),
    uniqueIndex('consent_documents_sequence_idx').on(t.patientId, t.sequence),
  ],
);

export const consentSigner = pgEnum('consent_signer', ['patient', 'doctor']);

/**
 * One signature on a document, at one signature block. The image (PNG) is
 * sealed; a doctor's is a copy of her saved signature at that moment.
 */
export const consentSignatures = pgTable(
  'consent_signatures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    documentId: uuid('document_id')
      .notNull()
      .references(() => consentDocuments.id, { onDelete: 'cascade' }),
    blockId: text('block_id').notNull(),
    role: consentSigner('role').notNull(),
    /** Who was logged in: the doctor herself, or who held the tablet. */
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    image: text('image').notNull(),
    signedAt: timestamp('signed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('consent_signatures_document_block_idx').on(
      t.documentId,
      t.blockId,
    ),
  ],
);

/**
 * A passkey: a phone, tablet or computer that may log a user in with its
 * fingerprint, face or screen lock. Only the public key is kept; the
 * fingerprint or face never leaves the device.
 */
export const passkeys = pgTable(
  'passkeys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The credential ID the device sends back, base64url. */
    credentialId: text('credential_id').notNull().unique(),
    /** COSE public key, base64url. */
    publicKey: text('public_key').notNull(),
    /** Signature counter (0 on most passkeys); a drop means a cloned key. */
    counter: bigint('counter', { mode: 'number' }).notNull().default(0),
    transports: text('transports').array().notNull().default([]),
    /** The name the user gave the device, e.g. "Telefon". */
    name: text('name').notNull(),
    createdAt: createdAt(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (t) => [index('passkeys_user_idx').on(t.userId)],
);

export const webauthnPurpose = pgEnum('webauthn_purpose', [
  'register',
  'login',
]);

/**
 * Challenges handed out for a passkey ceremony. Each is used once and lives
 * a few minutes; kept in the database because the API runs on several
 * instances. A login challenge has no user: the device says who it is.
 */
export const webauthnChallenges = pgTable(
  'webauthn_challenges',
  {
    challenge: text('challenge').primaryKey(),
    purpose: webauthnPurpose('purpose').notNull(),
    userId: uuid('user_id').references(() => users.id, {
      onDelete: 'cascade',
    }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('webauthn_challenges_expires_idx').on(t.expiresAt)],
);
