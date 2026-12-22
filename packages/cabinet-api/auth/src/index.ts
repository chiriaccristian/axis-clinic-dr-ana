export { AuthService, SESSION_MAX_AGE_MS } from './lib/auth.service';
export type { SessionUser, SetupInput } from './lib/auth.service';
export { parseAllowedUsers } from './lib/allowed-users';
export type { AllowedUser, Role } from './lib/allowed-users';
export { createGoogleVerifier } from './lib/google-verifier';
export type {
  GoogleIdentity,
  GoogleVerifier,
  IdTokenClient,
} from './lib/google-verifier';
export {
  createAuthRouter,
  createRequireUser,
  currentUser,
  handle,
  rateLimit,
  sessionCookieName,
} from './lib/http';
export type { AuthHttpOptions, AuthRouterOptions } from './lib/http';
