import type { GoogleIdentity, GoogleVerifier } from './google-verifier';

/**
 * Test double: a credential is accepted when it is a key of `identities`.
 * Addresses are fictional.
 */
export function fakeGoogle(
  identities: Record<string, GoogleIdentity>,
): GoogleVerifier {
  return { verify: async (credential) => identities[credential] ?? null };
}

export const OWNER = 'doctor@example.com';
export const ADMIN = 'asistent@example.com';

export const identities: Record<string, GoogleIdentity> = {
  'owner-token': {
    email: 'Doctor@Example.com',
    emailVerified: true,
    name: 'Dr. Test',
  },
  'admin-token': { email: ADMIN, emailVerified: true, name: null },
  'stranger-token': {
    email: 'altcineva@example.com',
    emailVerified: true,
    name: 'X',
  },
  'unverified-token': { email: OWNER, emailVerified: false, name: 'Dr. Test' },
};
