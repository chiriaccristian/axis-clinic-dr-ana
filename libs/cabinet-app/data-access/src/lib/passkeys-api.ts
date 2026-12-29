import type { PasskeyInfo, SessionUser } from '@org/cabinet-models';
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { ApiError, apiRequest } from './api-client';

/**
 * The browser's errors as API-style codes: closing the fingerprint or
 * Face ID prompt is `passkey_cancelled`, a device already added
 * `passkey_exists`, anything else `passkey_failed`.
 */
function ceremonyError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String(err.code)
      : '';
  const name = err instanceof Error ? err.name : '';
  if (code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED')
    return new ApiError(409, 'passkey_exists');
  if (
    name === 'NotAllowedError' ||
    name === 'AbortError' ||
    code === 'ERROR_CEREMONY_ABORTED'
  )
    return new ApiError(0, 'passkey_cancelled');
  return new ApiError(0, 'passkey_failed');
}

async function ceremony<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    throw ceremonyError(err);
  }
}

/** Login with fingerprint or Face ID (passkeys) and the user's devices. */
export const passkeysApi = {
  /** False on browsers without WebAuthn (then only Google is offered). */
  supported: (): boolean => browserSupportsWebAuthn(),

  /** Asks the device for its fingerprint or face, then opens a session. */
  login: async (): Promise<SessionUser> => {
    const optionsJSON = await apiRequest<PublicKeyCredentialRequestOptionsJSON>(
      '/auth/passkeys/login/options',
      { method: 'POST' },
    );
    const response = await ceremony(() => startAuthentication({ optionsJSON }));
    return apiRequest<SessionUser>('/auth/passkeys/login', {
      method: 'POST',
      body: { response },
    });
  },

  list: () => apiRequest<PasskeyInfo[]>('/auth/passkeys'),

  /** Adds this device for the logged-in user, under `name`. */
  add: async (name: string): Promise<PasskeyInfo> => {
    const optionsJSON =
      await apiRequest<PublicKeyCredentialCreationOptionsJSON>(
        '/auth/passkeys/register/options',
        { method: 'POST' },
      );
    const response = await ceremony(() => startRegistration({ optionsJSON }));
    return apiRequest<PasskeyInfo>('/auth/passkeys', {
      method: 'POST',
      body: { response, name },
    });
  },

  remove: (id: string) =>
    apiRequest<void>(`/auth/passkeys/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};
