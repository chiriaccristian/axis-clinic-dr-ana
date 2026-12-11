import { sql } from 'drizzle-orm';
import {
  bigserial,
  check,
  bigint,
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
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

export const mediaKind = pgEnum('media_kind', ['photo', 'document', 'other']);

export const mediaStatus = pgEnum('media_status', [
  'pending',
  'uploaded',
  'deleted',
]);

/** Photos or documents of a service. Metadata only; the file is in the private bucket. */
export const mediaFiles = pgTable(
  'media_files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id),
    kind: mediaKind('kind').notNull(),
    status: mediaStatus('status').notNull().default('pending'),
    objectKey: text('object_key').notNull().unique(),
    contentType: text('content_type').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    uploadedBy: text('uploaded_by').notNull(),
    createdAt: createdAt(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [index('media_files_service_idx').on(t.tenantId, t.serviceId, t.kind)],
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
