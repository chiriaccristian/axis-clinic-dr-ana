import { OAuth2Client, type TokenPayload } from 'google-auth-library';

/** What Google vouches for after a "Sign in with Google" button. */
export interface GoogleIdentity {
  email: string;
  emailVerified: boolean;
  name: string | null;
}

export interface GoogleVerifier {
  /** The identity in a Google ID token, or null if the token is not valid. */
  verify(credential: string): Promise<GoogleIdentity | null>;
}

/** The part of OAuth2Client used here, so tests can pass a fake. */
export interface IdTokenClient {
  verifyIdToken(options: {
    idToken: string;
    audience: string;
  }): Promise<{ getPayload(): TokenPayload | undefined }>;
}

/**
 * Checks a Google ID token: signature (Google's public keys), expiry, issuer
 * and that it was issued for this app's OAuth client ID.
 */
export function createGoogleVerifier(
  clientId: string,
  client: IdTokenClient = new OAuth2Client(),
): GoogleVerifier {
  return {
    async verify(credential) {
      try {
        const ticket = await client.verifyIdToken({
          idToken: credential,
          audience: clientId,
        });
        const payload = ticket.getPayload();
        if (!payload?.email) return null;
        return {
          email: payload.email,
          emailVerified: payload.email_verified === true,
          name: payload.name ?? null,
        };
      } catch {
        return null;
      }
    },
  };
}
