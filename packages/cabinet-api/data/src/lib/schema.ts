import {
  bigserial,
  date,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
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
