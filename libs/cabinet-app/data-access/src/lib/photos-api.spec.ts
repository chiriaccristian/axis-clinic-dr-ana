import { jsonResponse } from '../test-utils';
import { photosApi } from './photos-api';

describe('photosApi', () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const image = new Blob(['jpeg-bytes'], { type: 'image/jpeg' });

  it('lists and removes photos', async () => {
    fetchMock.mockImplementation(async () => jsonResponse(200, { data: [] }));
    await photosApi.list('p1');
    fetchMock.mockImplementation(
      async () => new Response(null, { status: 204 }),
    );
    await photosApi.remove('p1', 'f1');
    expect(
      fetchMock.mock.calls.map(([url, init]) => [url, init?.method]),
    ).toEqual([
      ['/api/patients/p1/photos', 'GET'],
      ['/api/patients/p1/photos/f1', 'DELETE'],
    ]);
  });

  it('asks for a link, puts the image there and confirms', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/patients/p1/photos')
        return jsonResponse(201, {
          data: { id: 'f1', uploadUrl: 'https://bucket.test/put' },
        });
      if (url === 'https://bucket.test/put')
        return new Response(null, { status: 200 });
      return jsonResponse(200, { data: { id: 'f1' } });
    });
    await expect(photosApi.upload('p1', image, 'image/jpeg')).resolves.toEqual({
      id: 'f1',
    });
    const [ask, put, confirm] = fetchMock.mock.calls;
    expect(JSON.parse(String(ask[1]?.body))).toEqual({
      contentType: 'image/jpeg',
      sizeBytes: image.size,
    });
    expect(put[1]).toMatchObject({
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: image,
    });
    expect(confirm[0]).toBe('/api/patients/p1/photos/f1/confirm');
  });

  it('reports a refused or lost upload', async () => {
    const answers = [
      () => jsonResponse(201, { data: { id: 'f1', uploadUrl: 'https://b/x' } }),
      () => new Response(null, { status: 403 }),
    ];
    fetchMock.mockImplementation(async () =>
      (answers.shift() as () => Response)(),
    );
    await expect(
      photosApi.upload('p1', image, 'image/jpeg'),
    ).rejects.toMatchObject({
      code: 'upload_failed',
      status: 403,
    });
    fetchMock.mockReset();
    fetchMock
      .mockImplementationOnce(async () =>
        jsonResponse(201, { data: { id: 'f1', uploadUrl: 'https://b/x' } }),
      )
      .mockImplementationOnce(async () => {
        throw new TypeError('offline');
      });
    await expect(
      photosApi.upload('p1', image, 'image/jpeg'),
    ).rejects.toMatchObject({
      code: 'upload_failed',
      status: 0,
    });
  });
});
