import { jsonResponse } from '../test-utils';
import { recallsApi } from './recalls-api';

describe('recallsApi', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lists and dismisses recalls', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: [] }));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await recallsApi.list()).toEqual([]);
    await recallsApi.dismiss('a1');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/recalls');
    expect(fetchMock.mock.calls[1]).toEqual([
      '/api/recalls/a1/dismiss',
      expect.objectContaining({ method: 'POST' }),
    ]);
  });
});
