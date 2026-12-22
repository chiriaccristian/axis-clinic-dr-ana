import { jsonResponse } from '../test-utils';
import { appointmentsApi } from './appointments-api';

const input = {
  startsAt: '2026-12-23T08:00:00.000Z',
  durationMin: 30,
  locationId: 'l1',
  procedureId: null,
  patientId: null,
  status: 'scheduled' as const,
};

describe('appointmentsApi', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => jsonResponse(200, { data: [] }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const call = (index: number) =>
    fetchMock.mock.calls[index] as [string, RequestInit];

  it('lists a range and writes appointments', async () => {
    await appointmentsApi.list(
      '2026-12-22T22:00:00.000Z',
      '2026-12-23T22:00:00.000Z',
    );
    await appointmentsApi.create(input);
    await appointmentsApi.update('a1', input);
    expect(call(0)[0]).toBe(
      '/api/appointments?from=2026-12-22T22%3A00%3A00.000Z&to=2026-12-23T22%3A00%3A00.000Z',
    );
    expect(call(1)[1].method).toBe('POST');
    expect(call(2)).toEqual([
      '/api/appointments/a1',
      expect.objectContaining({ method: 'PUT', body: JSON.stringify(input) }),
    ]);
  });

  it("reads a patient's history", async () => {
    await appointmentsApi.forPatient('p1');
    expect(call(0)[0]).toBe('/api/patients/p1/appointments');
  });
});
