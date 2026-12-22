import type { TokenPayload } from 'google-auth-library';
import { createGoogleVerifier, type IdTokenClient } from './google-verifier';

function clientReturning(payload: TokenPayload | undefined): IdTokenClient {
  return {
    verifyIdToken: vi.fn(async () => ({ getPayload: () => payload })),
  };
}

describe('createGoogleVerifier', () => {
  it('checks the token against the app client ID and reads the identity', async () => {
    const client = clientReturning({
      iss: 'https://accounts.google.com',
      sub: '1',
      aud: 'client-id',
      iat: 0,
      exp: 1,
      email: 'doctor@example.com',
      email_verified: true,
      name: 'Dr. Test',
    });

    const identity = await createGoogleVerifier('client-id', client).verify(
      'id-token',
    );

    expect(client.verifyIdToken).toHaveBeenCalledWith({
      idToken: 'id-token',
      audience: 'client-id',
    });
    expect(identity).toEqual({
      email: 'doctor@example.com',
      emailVerified: true,
      name: 'Dr. Test',
    });
  });

  it('treats a missing verification flag and name as false and null', async () => {
    const identity = await createGoogleVerifier(
      'client-id',
      clientReturning({
        iss: 'x',
        sub: '1',
        aud: 'client-id',
        iat: 0,
        exp: 1,
        email: 'doctor@example.com',
      }),
    ).verify('id-token');

    expect(identity).toEqual({
      email: 'doctor@example.com',
      emailVerified: false,
      name: null,
    });
  });

  it('returns null without an e-mail or a payload', async () => {
    expect(
      await createGoogleVerifier('id', clientReturning(undefined)).verify('t'),
    ).toBeNull();
  });

  it('returns null when Google rejects the token', async () => {
    const client: IdTokenClient = {
      verifyIdToken: async () => {
        throw new Error('Wrong recipient');
      },
    };
    expect(await createGoogleVerifier('id', client).verify('t')).toBeNull();
  });

  it('builds the real Google client when none is given', () => {
    // No verify call: it would fetch Google's keys over the network.
    expect(typeof createGoogleVerifier('id').verify).toBe('function');
  });
});
