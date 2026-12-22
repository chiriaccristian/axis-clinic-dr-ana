import { jsonResponse } from '../test-utils';
import { ApiError, apiRequest } from './api-client';
import { authApi } from './auth-api';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('apiRequest', () => {
  it('sends JSON on the same origin and returns the data field', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: { ok: true } }));

    expect(
      await apiRequest('/thing', { method: 'POST', body: { a: 1 } }),
    ).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/thing', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: '{"a":1}',
    });
  });

  it('sends a plain GET without a body', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: 1 }));
    await apiRequest('/thing');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'GET',
      headers: { Accept: 'application/json' },
      body: undefined,
    });
  });

  it('returns nothing for 204', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    expect(await apiRequest('/thing')).toBeUndefined();
  });

  it('turns an error body into an ApiError with its code', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(403, { error: { code: 'not_allowed', message: 'x' } }),
    );
    await expect(apiRequest('/thing')).rejects.toEqual(
      new ApiError(403, 'not_allowed'),
    );
  });

  it.each([
    ['an error without a code', 500, { error: 'boom' }],
    ['an error body that is not JSON', 502, undefined],
    ['a success without data', 200, { other: 1 }],
    ['an error that is not an object', 500, 'text'],
  ])('answers generic for %s', async (label, status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(status, body));
    await expect(apiRequest('/thing')).rejects.toMatchObject({
      status,
      code: 'generic',
    });
  });

  it('answers network when the request does not leave', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    await expect(apiRequest('/thing')).rejects.toMatchObject({
      status: 0,
      code: 'network',
    });
  });
});

describe('authApi', () => {
  it('reads the login config and posts the Google credential', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, { data: { googleClientId: 'id' } }),
      )
      .mockResolvedValueOnce(jsonResponse(200, { data: { id: 'u1' } }));

    expect(await authApi.config()).toEqual({ googleClientId: 'id' });
    expect(await authApi.google('cred')).toEqual({ id: 'u1' });
    expect(fetchMock.mock.calls[1][1]?.body).toBe('{"credential":"cred"}');
  });

  it('answers null from me without a session, and rethrows other errors', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, { error: { code: 'unauthenticated', message: 'x' } }),
    );
    expect(await authApi.me()).toBeNull();

    fetchMock.mockResolvedValueOnce(jsonResponse(500, {}));
    await expect(authApi.me()).rejects.toMatchObject({ status: 500 });
  });
});
