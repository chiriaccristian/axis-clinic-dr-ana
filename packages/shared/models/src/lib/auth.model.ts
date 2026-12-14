/** Platform owner (no laboratory), laboratory manager, or dental technician. */
export type Role = 'super_admin' | 'manager' | 'technician';

export const ROLES: readonly Role[] = ['super_admin', 'manager', 'technician'];

/** The logged-in user, as returned by `GET /api/auth/me` and login. */
export interface SessionUser {
  id: string;
  tenantId: string | null;
  /** The laboratory's name, shown in the CRM header; null for a super admin. */
  tenantName: string | null;
  role: Role;
  username: string;
}

/** A row of `GET /api/users`. */
export interface UserSummary {
  id: string;
  tenantId: string | null;
  role: Role;
  username: string;
  email: string;
  status: 'active' | 'disabled';
  lastLoginAt: string | null;
}

/** A tenant: one dental laboratory. */
export interface Tenant {
  id: string;
  name: string;
  createdAt: string;
}

export interface CreateInvitationInput {
  email: string;
  role: Role;
  /** Required when a super admin invites a manager or technician. */
  tenantId?: string | null;
}

/**
 * `acceptUrl` is present only when the email was not sent. `emailFailed` is
 * true when an email provider is configured but refused or failed the send.
 */
export interface InvitationResult {
  id: string;
  emailed: boolean;
  emailFailed?: boolean;
  acceptUrl?: string;
}

export interface AcceptInvitationInput {
  token: string;
  username: string;
  password: string;
}

/** Error body of every API endpoint. */
export interface ApiErrorBody {
  error: { code: string; message: string };
}

/** Enforced by the API; the CRM checks it before submitting. */
export const MIN_PASSWORD_LENGTH = 10;

/** Usernames are stored lowercase. */
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;
