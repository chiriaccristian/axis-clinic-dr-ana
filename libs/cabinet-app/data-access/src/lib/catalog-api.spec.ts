import { EMPTY_PRACTICE_PROFILE } from '@org/cabinet-models';
import { jsonResponse } from '../test-utils';
import { catalogApi } from './catalog-api';

const location = {
  name: 'Clinica Alfa',
  address: null,
  mapsUrl: null,
  color: '#62303f',
  active: true,
};
const procedure = {
  name: 'Extracție',
  line: 'surgery' as const,
  durationMin: 30,
  priceBani: null,
  recallDays: null,
  active: true,
};

describe('catalogApi', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => jsonResponse(200, { data: [] }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  function call(index = 0): [string, RequestInit] {
    return fetchMock.mock.calls[index] as [string, RequestInit];
  }

  it('reads and writes locations', async () => {
    await catalogApi.locations();
    await catalogApi.createLocation(location);
    await catalogApi.updateLocation('id-1', location);
    expect(call(0)[0]).toBe('/api/locations');
    expect(call(1)).toEqual([
      '/api/locations',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(location),
      }),
    ]);
    expect(call(2)[0]).toBe('/api/locations/id-1');
    expect(call(2)[1].method).toBe('PUT');
  });

  it('reads and writes procedures', async () => {
    await catalogApi.procedures();
    await catalogApi.createProcedure(procedure);
    await catalogApi.updateProcedure('id-2', procedure);
    expect(call(0)[0]).toBe('/api/procedures');
    expect(call(1)[1].method).toBe('POST');
    expect(call(2)).toEqual([
      '/api/procedures/id-2',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify(procedure),
      }),
    ]);
  });

  it('reads and sets the evening e-mail address', async () => {
    await catalogApi.digest();
    await catalogApi.setDigest(null);
    expect(call(0)[0]).toBe('/api/settings/digest');
    expect(call(1)).toEqual([
      '/api/settings/digest',
      expect.objectContaining({ method: 'PUT', body: '{"email":null}' }),
    ]);
    await catalogApi.setDigestEnabled(false);
    expect(call(2)).toEqual([
      '/api/settings/digest',
      expect.objectContaining({ method: 'PUT', body: '{"enabled":false}' }),
    ]);
  });

  it('reads and saves the practice profile', async () => {
    await catalogApi.practice();
    await catalogApi.setPractice(EMPTY_PRACTICE_PROFILE);
    expect(call(0)[0]).toBe('/api/settings/practice');
    expect(call(1)).toEqual([
      '/api/settings/practice',
      expect.objectContaining({ method: 'PUT' }),
    ]);
  });
});
