import { jsonResponse } from '../test-utils';
import { patientsApi } from './patients-api';

const input = {
  lastName: 'Popescu',
  firstName: 'Ioana',
  phone: null,
  email: null,
  birthDate: null,
  allergies: null,
  medicalNotes: null,
  address: null,
  photoConsentOn: null,
};

describe('patientsApi', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => jsonResponse(200, { data: [] }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const call = (index: number) =>
    fetchMock.mock.calls[index] as [string, RequestInit];

  it('calls the patient routes, with the search text in the body', async () => {
    await patientsApi.recent();
    await patientsApi.search('pop');
    await patientsApi.get('p1');
    await patientsApi.create(input);
    await patientsApi.update('p1', input);
    await patientsApi.historyCounts('p1');
    await patientsApi.remove('p1');
    expect(call(0)[0]).toBe('/api/patients');
    expect(call(1)).toEqual([
      '/api/patients/search',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ query: 'pop' }),
      }),
    ]);
    expect(call(2)[0]).toBe('/api/patients/p1');
    expect(call(3)[1].method).toBe('POST');
    expect(call(4)).toEqual([
      '/api/patients/p1',
      expect.objectContaining({ method: 'PUT' }),
    ]);
    expect(call(5)[0]).toBe('/api/patients/p1/history-counts');
    expect(call(6)).toEqual([
      '/api/patients/p1',
      expect.objectContaining({ method: 'DELETE' }),
    ]);
  });
});
