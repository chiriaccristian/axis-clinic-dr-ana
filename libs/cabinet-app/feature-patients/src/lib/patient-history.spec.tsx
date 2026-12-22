import { render, screen, within } from '@testing-library/react';
import { PatientHistory } from './patient-history';

const fetchMock = vi.fn<typeof fetch>();
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const location = { id: 'l1', name: 'Clinica Alfa', color: '#62303f' };
const visit = (
  id: string,
  startsAt: string,
  status: string,
  procedure: { id: string; name: string; line: string } | null,
) => ({
  id,
  startsAt,
  endsAt: startsAt,
  status,
  location,
  procedure,
  patient: { id: 'p1', lastName: 'Popescu', firstName: 'Ioana' },
});
const extraction = { id: 'x', name: 'Extracție molar', line: 'surgery' };

const now = () => new Date('2026-12-22T18:00:00.000Z');

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('PatientHistory', () => {
  it('lists the visits with procedure, place and status', async () => {
    fetchMock.mockResolvedValue(
      json(200, {
        data: [
          visit('a3', '2027-01-05T08:00:00.000Z', 'scheduled', extraction),
          visit('a2', '2026-12-31T22:30:00.000Z', 'done', extraction),
          visit('a1', '2026-11-02T07:00:00.000Z', 'no_show', null),
        ],
      }),
    );
    render(<PatientHistory patientId="p1" now={now} />);
    const list = await screen.findByRole('list', { name: 'Istoric' });
    const rows = within(list)
      .getAllByRole('listitem')
      .map((row) => (row.textContent ?? '').replace(/\s+/g, ' '));
    expect(rows[0]).toBe(
      'Extracție molarUrmează5 ian. 2027, 10:00 · Clinica Alfa · Chirurgie',
    );
    // 22:30 UTC on 31 Dec is already 2027 in Bucharest.
    expect(rows[1]).toBe(
      'Extracție molarEfectuat1 ian. 2027, 00:30 · Clinica Alfa · Chirurgie',
    );
    expect(rows[2]).toBe(
      'Fără procedură trecutăNeprezentat2 nov. 2026, 09:00 · Clinica Alfa',
    );
    expect(fetchMock.mock.calls[0][0]).toBe('/api/patients/p1/appointments');
  });

  it('says when there are no visits, and when the history fails', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { data: [] }));
    const { unmount } = render(<PatientHistory patientId="p1" />);
    expect(
      await screen.findByText('Pacientul nu are încă programări.'),
    ).toBeTruthy();
    unmount();
    fetchMock.mockResolvedValueOnce(
      json(500, { error: { code: 'internal_error', message: 'x' } }),
    );
    render(<PatientHistory patientId="p1" />);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });
});
