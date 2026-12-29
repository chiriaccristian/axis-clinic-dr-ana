/** Owner = the doctor; admin = her assistant. Both have full access. */
export type Role = 'owner' | 'admin';

/** The logged-in account, as GET /api/auth/me returns it. */
export interface SessionUser {
  id: string;
  tenantId: string;
  role: Role;
  email: string;
  name: string | null;
}

/** Public login settings, as GET /api/auth/config returns them. */
export interface AuthConfig {
  /** OAuth client ID for the "Sign in with Google" button. */
  googleClientId: string;
  /**
   * True when this address can use passkeys (fingerprint or Face ID):
   * the server knows the exact origin the app is served from.
   */
  passkeys: boolean;
}
