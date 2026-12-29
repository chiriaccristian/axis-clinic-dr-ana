import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';
import { jsonResponse } from '../test-utils';
import { ApiError } from './api-client';
import { passkeysApi } from './passkeys-api';

vi.mock('@simplewebauthn/browser', () => ({
  browserSupportsWebAuthn: vi.fn(() => true),
  startAuthentication: vi.fn(),
  startRegistration: vi.fn(),
}));

const user = {
  id: 'u1',
  tenantId: 't1',
  role: 'owner',
  email: 'doctor@example.com',
  name: 'Dr. Test',
};
const device = {
  id: 'p1',
  name: 'Telefon',
  createdAt: '2026-12-29T08:00:00.000Z',
  lastUsedAt: null,
};

function named(name: string, extra: Record<string, unknown> = {}): Error {
  return Object.assign(new Error('x'), { name }, extra);
}

describe('passkeysApi', () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const calls = () =>
    fetchMock.mock.calls.map(([url, init]) => [
      url,
      init?.method,
      init?.body ? JSON.parse(String(init.body)) : undefined,
    ]);

  it('tells whether the browser supports passkeys', () => {
    expect(passkeysApi.supported()).toBe(true);
    vi.mocked(browserSupportsWebAuthn).mockReturnValueOnce(false);
    expect(passkeysApi.supported()).toBe(false);
  });

  it('logs in: options, the device answer, then the session', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { data: { challenge: 'c' } }))
      .mockResolvedValueOnce(jsonResponse(200, { data: user }));
    vi.mocked(startAuthentication).mockResolvedValueOnce({
      id: 'cred',
    } as never);

    await expect(passkeysApi.login()).resolves.toEqual(user);
    expect(startAuthentication).toHaveBeenCalledWith({
      optionsJSON: { challenge: 'c' },
    });
    expect(calls()).toEqual([
      ['/api/auth/passkeys/login/options', 'POST', undefined],
      ['/api/auth/passkeys/login', 'POST', { response: { id: 'cred' } }],
    ]);
  });

  it('adds this device, lists and removes devices', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { data: { challenge: 'r' } }))
      .mockResolvedValueOnce(jsonResponse(201, { data: device }))
      .mockResolvedValueOnce(jsonResponse(200, { data: [device] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.mocked(startRegistration).mockResolvedValueOnce({
      id: 'new',
    } as never);

    await expect(passkeysApi.add('Telefon')).resolves.toEqual(device);
    await expect(passkeysApi.list()).resolves.toEqual([device]);
    await passkeysApi.remove('p1');
    expect(calls()).toEqual([
      ['/api/auth/passkeys/register/options', 'POST', undefined],
      [
        '/api/auth/passkeys',
        'POST',
        { response: { id: 'new' }, name: 'Telefon' },
      ],
      ['/api/auth/passkeys', 'GET', undefined],
      ['/api/auth/passkeys/p1', 'DELETE', undefined],
    ]);
  });

  it('turns the browser errors into codes', async () => {
    const cases: [unknown, string][] = [
      [named('NotAllowedError'), 'passkey_cancelled'],
      [named('AbortError'), 'passkey_cancelled'],
      [
        named('WebAuthnError', { code: 'ERROR_CEREMONY_ABORTED' }),
        'passkey_cancelled',
      ],
      [
        named('WebAuthnError', {
          code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED',
        }),
        'passkey_exists',
      ],
      [named('SecurityError'), 'passkey_failed'],
      ['odd', 'passkey_failed'],
      [new ApiError(500, 'internal'), 'internal'],
    ];
    for (const [thrown, code] of cases) {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, { data: { challenge: 'r' } }),
      );
      vi.mocked(startRegistration).mockRejectedValueOnce(thrown);
      await expect(passkeysApi.add('Telefon')).rejects.toMatchObject({ code });
    }
  });
});
