import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { AgendaPage } from './agenda-page';

const fetchMock = vi.fn<typeof fetch>();
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const alfa = {
  id: '00000000-0000-4000-8000-000000000011',
  name: 'Clinica Alfa',
  address: null,
  mapsUrl: null,
  color: '#336699',
  active: true,
};
const botox = {
  id: '00000000-0000-4000-8000-000000000021',
  name: 'Toxină botulinică',
  line: 'aesthetic',
  durationMin: 40,
  priceBani: null,
  recallDays: 120,
  active: true,
};
const recall = (
  appointmentId: string,
  dueOn: string,
  lastName: string,
  firstName: string,
) => ({
  appointmentId,
  dueOn,
  lastVisitAt: '2026-08-20T08:00:00.000Z',
  patient: {
    id: `00000000-0000-4000-8000-0000000000${appointmentId.slice(1)}`,
    lastName,
    firstName,
  },
  procedure: { id: botox.id, name: botox.name, line: 'aesthetic' },
});

// Today is 23 Dec 2026 in Bucharest; the window ends on 6 Jan 2027.
const now = () => new Date('2026-12-23T07:00:00.000Z');
const overdue = recall('a31', '2026-12-20', 'Popescu', 'Ioana');
const soon = recall('a32', '2027-01-04', 'Ionescu', 'Mihai');
const later = recall('a33', '2027-03-01', 'Marin', 'Elena');

let recalls = [overdue, soon, later];

function serve(extra: Record<string, () => Response> = {}) {
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input).split('?')[0]}`;
    const routes: Record<string, () => Response> = {
      'GET /api/locations': () => json(200, { data: [alfa] }),
      'GET /api/procedures': () => json(200, { data: [botox] }),
      'GET /api/appointments': () => json(200, { data: [] }),
      'GET /api/recalls': () => json(200, { data: recalls }),
      ...extra,
    };
    const handler = routes[key];
    if (!handler) throw new Error(`unexpected ${key}`);
    return handler();
  });
}

function renderAgenda() {
  const router = createMemoryRouter(
    [{ path: '/', element: <AgendaPage now={now} searchDelayMs={0} /> }],
    { initialEntries: ['/'] },
  );
  render(<RouterProvider router={router} />);
}

beforeEach(() => {
  recalls = [overdue, soon, later];
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('RecallsPanel', () => {
  it('lists overdue and soon-due recalls, not later ones', async () => {
    serve();
    renderAgenda();
    const list = await screen.findByRole('list', {
      name: 'Pacienți de rechemat',
    });
    expect(
      screen.getByRole('heading', { name: 'De rechemat (2)' }),
    ).toBeTruthy();
    const rows = within(list)
      .getAllByRole('listitem')
      .map((row) => row.textContent);
    expect(rows).toEqual([
      'Popescu IoanaToxină botulinicăTrebuia să revină pe 20 dec.ProgrameazăRezolvat',
      'Ionescu MihaiToxină botulinicăRevine pe 4 ian.ProgrameazăRezolvat',
    ]);
    expect(
      within(list)
        .getByRole('link', { name: 'Popescu Ioana' })
        .getAttribute('href'),
    ).toBe(`/patients/${overdue.patient.id}`);
  });

  it('books from a recall with patient, procedure and date filled in', async () => {
    serve();
    renderAgenda();
    const list = await screen.findByRole('list', {
      name: 'Pacienți de rechemat',
    });
    const [, second] = within(list).getAllByRole('button', {
      name: 'Programează',
    });
    fireEvent.click(second);
    expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe(
      '2027-01-04',
    );
    expect(
      (screen.getByLabelText('Procedură') as HTMLSelectElement).value,
    ).toBe(botox.id);
    expect(
      (screen.getByLabelText('Durată (minute)') as HTMLInputElement).value,
    ).toBe('40');
    expect(screen.getByText('Ionescu Mihai')).toBeTruthy();
    // The panel hides while the form is open.
    expect(
      screen.queryByRole('list', { name: 'Pacienți de rechemat' }),
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Renunță' }));
    // An overdue recall is booked from today.
    fireEvent.click(
      within(
        await screen.findByRole('list', { name: 'Pacienți de rechemat' }),
      ).getAllByRole('button', { name: 'Programează' })[0],
    );
    expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe(
      '2026-12-23',
    );
  });

  it('takes a recall off with "Rezolvat"', async () => {
    serve({
      [`POST /api/recalls/${overdue.appointmentId}/dismiss`]: () => {
        recalls = [soon, later];
        return new Response(null, { status: 204 });
      },
    });
    renderAgenda();
    const list = await screen.findByRole('list', {
      name: 'Pacienți de rechemat',
    });
    fireEvent.click(
      within(list).getAllByRole('button', { name: 'Rezolvat' })[0],
    );
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'De rechemat (1)' }),
      ).toBeTruthy(),
    );
  });

  it('shows an error when a dismiss fails', async () => {
    serve({
      [`POST /api/recalls/${overdue.appointmentId}/dismiss`]: () =>
        json(500, { error: { code: 'internal_error', message: 'x' } }),
    });
    renderAgenda();
    const list = await screen.findByRole('list', {
      name: 'Pacienți de rechemat',
    });
    fireEvent.click(
      within(list).getAllByRole('button', { name: 'Rezolvat' })[0],
    );
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });

  it('stays hidden when nothing is due soon', async () => {
    recalls = [later];
    serve();
    renderAgenda();
    await screen.findByText('Nicio programare.');
    expect(screen.queryByRole('heading', { name: /De rechemat/ })).toBeNull();
  });

  it('reports a failed load', async () => {
    serve({
      'GET /api/recalls': () =>
        json(500, { error: { code: 'internal_error', message: 'x' } }),
    });
    renderAgenda();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });
});
