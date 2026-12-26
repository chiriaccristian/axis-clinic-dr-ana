import { jsonResponse } from '../test-utils';
import { signatureApi } from './signature-api';

describe('signatureApi', () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads, saves and removes my signature', async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse(200, { data: { image: null, updatedAt: null } }),
    );
    await signatureApi.get();
    await signatureApi.save('data:image/png;base64,iVBORw0KGgo');
    fetchMock.mockImplementation(
      async () => new Response(null, { status: 204 }),
    );
    await signatureApi.remove();
    expect(
      fetchMock.mock.calls.map(([url, init]) => [url, init?.method]),
    ).toEqual([
      ['/api/settings/signature', 'GET'],
      ['/api/settings/signature', 'PUT'],
      ['/api/settings/signature', 'DELETE'],
    ]);
  });
});
