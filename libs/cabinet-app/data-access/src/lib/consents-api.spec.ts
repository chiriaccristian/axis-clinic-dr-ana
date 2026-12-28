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

  it('asks whether images may be published', async () => {
    await consentsApi.imageConsent('p1');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/patients/p1/image-consent');
  });

  it('starts, fills, signs and discards a patient form', async () => {
    await consentsApi.forPatient('p1');
    await consentsApi.start('p1', 't1');
    await consentsApi.document('d1');
    await consentsApi.saveAnswers('d1', 'before', { a: 'x' });
    await consentsApi.sign('d1', 's1', 'data:image/png;base64,x');
    await consentsApi.signAsDoctor('d1');
    await consentsApi.setCopy('d1', 'a@example.test');
    await consentsApi.sendCopy('d1');
    await consentsApi.discard('d1');
    expect(
      fetchMock.mock.calls.map(([url, init]) => [
        url,
        init?.method,
        init?.body,
      ]),
    ).toEqual([
      ['/api/patients/p1/consents', 'GET', undefined],
      ['/api/patients/p1/consents', 'POST', '{"templateId":"t1"}'],
      ['/api/consents/d1', 'GET', undefined],
      [
        '/api/consents/d1/answers',
        'PUT',
        '{"stage":"before","answers":{"a":"x"}}',
      ],
      [
        '/api/consents/d1/signatures',
        'POST',
        '{"blockId":"s1","image":"data:image/png;base64,x"}',
      ],
      ['/api/consents/d1/doctor-signature', 'POST', undefined],
      ['/api/consents/d1/copy', 'PUT', '{"email":"a@example.test"}'],
      ['/api/consents/d1/copy/send', 'POST', undefined],
      ['/api/consents/d1', 'DELETE', undefined],
    ]);
    expect(consentsApi.pdfUrl('d1')).toBe('/api/consents/d1/pdf');
    expect(consentsApi.viewerPath('d1')).toBe('/consents/d1/pdf');
    expect(consentsApi.viewerPath('d1', 'post')).toBe(
      '/consents/d1/pdf?part=post',
    );
    expect(consentsApi.pdfUrl('d1', 'post')).toBe(
      '/api/consents/d1/pdf?part=post',
    );
    expect(consentsApi.viewerPath('d1', 'recommendations')).toBe(
      '/consents/d1/pdf?part=recommendations',
    );
  });

  it("reads, uploads and removes a form's recommendations picture", async () => {
    const file = new Blob(['x'], { type: 'image/png' });
    await consentsApi.recommendations('t1');
    await consentsApi.uploadRecommendationImage('t1', file);
    await consentsApi.removeRecommendationImage('t1');
    const [, upload] = fetchMock.mock.calls;
    expect(upload[0]).toBe('/api/consent-templates/t1/recommendations/image');
    expect(upload[1]).toMatchObject({
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': 'image/png' },
    });
    expect(
      fetchMock.mock.calls.map(([url, init]) => [url, init?.method]),
    ).toEqual([
      ['/api/consent-templates/t1/recommendations', 'GET'],
      ['/api/consent-templates/t1/recommendations/image', 'PUT'],
      ['/api/consent-templates/t1/recommendations/image', 'DELETE'],
    ]);
    expect(consentsApi.recommendationImageUrl('t1')).toBe(
      '/api/consent-templates/t1/recommendations/image',
    );
  });
});
