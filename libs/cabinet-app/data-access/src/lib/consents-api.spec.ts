import { jsonResponse } from '../test-utils';
import { consentsApi } from './consents-api';

describe('consentsApi', () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => jsonResponse(200, { data: {} }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lists, reads, imports and hides forms', async () => {
    await consentsApi.templates();
    await consentsApi.template('t1');
    await consentsApi.importTemplate({ key: 'k' });
    await consentsApi.setTemplateActive('t1', false);
    expect(
      fetchMock.mock.calls.map(([url, init]) => [
        url,
        init?.method,
        init?.body,
      ]),
    ).toEqual([
      ['/api/consent-templates', 'GET', undefined],
      ['/api/consent-templates/t1', 'GET', undefined],
      ['/api/consent-templates', 'POST', '{"key":"k"}'],
      ['/api/consent-templates/t1/active', 'PUT', '{"active":false}'],
    ]);
  });
});
