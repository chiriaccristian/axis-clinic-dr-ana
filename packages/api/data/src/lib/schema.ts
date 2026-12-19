import { sql } from 'drizzle-orm';
import {
  bigserial,
  check,
  bigint,
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/** A tenant (a dental laboratory). Every business row belongs to one. */
export const tenants = pgTable('tenants', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  createdAt: createdAt(),
});

const tenantId = () =>
  uuid('tenant_id')
    .notNull()
    .references(() => tenants.id);

/** Catalog of what the laboratory offers (crowns, bridges, dentures...). */
export const services = pgTable(
  'services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    description: text('description'),
    category: text('category'),
    /** Price in bani (1 RON = 100 bani), so money is never a float. */
    priceBani: integer('price_bani'),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('services_tenant_idx').on(t.tenantId, t.name)],
);

/**
 * A client of the laboratory: a dentist or a clinic that sends work.
 * Contact details are professional, but still personal data: never log them.
 */
export const doctors = pgTable(
  'doctors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    clinic: text('clinic'),
    city: text('city'),
    phone: text('phone'),
    email: text('email'),
    notes: text('notes'),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('doctors_tenant_idx').on(t.tenantId, t.name)],
);

export const workStatus = pgEnum('work_status', [
  'received',
  'in_progress',
  'ready',
  'delivered',
]);

export const paymentStatus = pgEnum('payment_status', ['unpaid', 'paid']);

/**
 * One job a doctor sends to the laboratory (a line in the lab's monthly
 * register). The patient name is personal data: never log it.
 */
export const works = pgTable(
  'works',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    doctorId: uuid('doctor_id')
      .notNull()
      .references(() => doctors.id),
    patientName: text('patient_name'),
    receivedOn: date('received_on', { mode: 'string' }).notNull(),
    dueOn: date('due_on', { mode: 'string' }),
    deliveredOn: date('delivered_on', { mode: 'string' }),
    /** Vita shade, e.g. A2. */
    shade: text('shade'),
    status: workStatus('status').notNull().default('received'),
    paymentStatus: paymentStatus('payment_status').notNull().default('unpaid'),
    /** Discount (negative) or extra (positive) on top of the items, in bani. */
    adjustmentBani: integer('adjustment_bani').notNull().default(0),
    adjustmentReason: text('adjustment_reason'),
    /** Sum of the items plus the adjustment, kept for monthly totals. */
    totalBani: integer('total_bani').notNull(),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('works_tenant_received_idx').on(t.tenantId, t.receivedOn),
    index('works_doctor_idx').on(t.tenantId, t.doctorId),
  ],
);

/** What a work is made of: a catalog service times a number of elements. */
export const workItems = pgTable(
  'work_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    workId: uuid('work_id')
      .notNull()
      .references(() => works.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id),
    /** The service name when the work was saved, so old works keep it. */
    serviceName: text('service_name').notNull(),
    quantity: smallint('quantity').notNull(),
    /** Price per element when the work was saved, in bani. */
    unitPriceBani: integer('unit_price_bani').notNull(),
    position: smallint('position').notNull(),
  },
  (t) => [index('work_items_work_idx').on(t.workId)],
);

/** The technicians who did a work (up to three, in order). */
export const workTechnicians = pgTable(
  'work_technicians',
  {
    tenantId: tenantId(),
    workId: uuid('work_id')
      .notNull()
      .references(() => works.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    position: smallint('position').notNull(),
  },
  (t) => [
    uniqueIndex('work_technicians_work_user_idx').on(t.workId, t.userId),
    index('work_technicians_user_idx').on(t.tenantId, t.userId),
  ],
);

export const mediaKind = pgEnum('media_kind', ['photo', 'document', 'other']);

export const mediaStatus = pgEnum('media_status', [
  'pending',
  'uploaded',
  'deleted',
]);

/**
 * Photos or documents of a service or of a work (at most one owner).
 * Metadata only; the file is in the private bucket. A deleted work keeps its
 * file rows, marked deleted, with `work_id` cleared.
 */
export const mediaFiles = pgTable(
  'media_files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    serviceId: uuid('service_id').references(() => services.id),
    workId: uuid('work_id').references(() => works.id, {
      onDelete: 'set null',
    }),
    kind: mediaKind('kind').notNull(),
    status: mediaStatus('status').notNull().default('pending'),
    objectKey: text('object_key').notNull().unique(),
    contentType: text('content_type').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    uploadedBy: text('uploaded_by').notNull(),
    createdAt: createdAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('media_files_service_idx').on(t.tenantId, t.serviceId, t.kind),
    index('media_files_work_idx').on(t.tenantId, t.workId),
    check(
      'media_files_one_owner',
      sql`num_nonnulls(${t.serviceId}, ${t.workId}) <= 1`,
    ),
  ],
);

/** Who did what to which record. IDs only, never personal data. */
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    tenantId: tenantId(),
    actorId: text('actor_id').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('audit_log_entity_idx').on(t.tenantId, t.entityType, t.entityId),
  ],
);

export const userRole = pgEnum('user_role', [
  'super_admin',
  'manager',
  'technician',
]);

export const userStatus = pgEnum('user_status', ['active', 'disabled']);

/**
 * People who log in to the CRM. A super admin runs the platform and has no
 * tenant; managers and technicians belong to exactly one laboratory.
 */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').references(() => tenants.id),
    role: userRole('role').notNull(),
    /** Stored lowercase. */
    email: text('email').notNull().unique(),
    /** Stored lowercase; used to log in. */
    username: text('username').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    status: userStatus('status').notNull().default('active'),
    failedLogins: integer('failed_logins').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    /**
     * Set when a user who appears on works is deleted: the row stays so the
     * work register keeps their name, but the account is closed and hidden.
     */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index('users_tenant_idx').on(t.tenantId),
    check(
      'users_tenant_matches_role',
      sql`(${t.role} = 'super_admin') = (${t.tenantId} is null)`,
    ),
  ],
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

/** Single-use account invitations sent by email. */
export const invitations = pgTable(
  'invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tokenHash: text('token_hash').notNull().unique(),
    tenantId: uuid('tenant_id').references(() => tenants.id),
    role: userRole('role').notNull(),
    email: text('email').notNull(),
    invitedBy: uuid('invited_by').references(() => users.id),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  },
  (t) => [
    check(
      'invitations_tenant_matches_role',
      sql`(${t.role} = 'super_admin') = (${t.tenantId} is null)`,
    ),
  ],
);
