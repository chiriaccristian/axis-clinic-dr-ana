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
const fail = (code: string, status = 400) =>
  json(status, { error: { code, message: 'x' } });

const alfa = {
  id: '00000000-0000-4000-8000-000000000011',
  name: 'Clinica Alfa',
  address: null,
  mapsUrl: null,
  color: '#336699',
  active: true,
};
const old = {
  ...alfa,
  id: '00000000-0000-4000-8000-000000000010',
  name: 'Clinica Veche',
  active: false,
};
const extraction = {
  id: '00000000-0000-4000-8000-000000000021',
  name: 'Extracție',
  line: 'surgery',
  durationMin: 45,
  priceBani: null,
  recallDays: null,
  active: true,
};
const retired = {
  ...extraction,
  id: '00000000-0000-4000-8000-000000000020',
  name: 'Procedură veche',
  active: false,
};
const ioana = {
  id: '00000000-0000-4000-8000-000000000031',
  lastName: 'Popescu',
  firstName: 'Ioana',
  phone: '0712 345 678',
  birthDate: null,
};

const booked = {
  id: 'a1',
  startsAt: '2026-12-23T08:00:00.000Z',
  endsAt: '2026-12-23T08:45:00.000Z',
  status: 'scheduled',
  location: {
    id: '00000000-0000-4000-8000-000000000011',
    name: 'Clinica Alfa',
    color: '#336699',
  },
  procedure: {
    id: '00000000-0000-4000-8000-000000000021',
    name: 'Extracție',
    line: 'surgery',
  },
  patient: {
    id: '00000000-0000-4000-8000-000000000031',
    lastName: 'Popescu',
    firstName: 'Ioana',
  },
};
const blocked = {
  ...booked,
  id: 'a2',
  startsAt: '2026-12-23T12:00:00.000Z',
  endsAt: '2026-12-23T13:00:00.000Z',
  status: 'cancelled',
  procedure: null,
  patient: null,
};

type Handler = (body: unknown, url: string) => Response | Promise<Response>;
function serve(routes: Record<string, Handler>) {
  fetchMock.mockImplementation(async (input, init) => {
    const url = String(input);
    const key = `${init?.method ?? 'GET'} ${url.split('?')[0]}`;
    const handler = routes[key];
    if (!handler) throw new Error(`unexpected ${key}`);
    return handler(init?.body ? JSON.parse(String(init.body)) : undefined, url);
  });
}
const sent = (method: string, path: string): unknown =>
  JSON.parse(
    String(
      fetchMock.mock.calls.find(
        ([input, init]) => String(input) === path && init?.method === method,
      )?.[1]?.body,
    ),
  );
const listCalls = () =>
  fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.startsWith('/api/appointments?'));

const now = () => new Date('2026-12-23T07:00:00.000Z');

function renderAt(path = '/') {
  const router = createMemoryRouter(
    [
      { path: '/', element: <AgendaPage now={now} searchDelayMs={0} /> },
      { path: '/patients/:id', element: <p>fișă</p> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const catalog = {
  'GET /api/locations': () => json(200, { data: [alfa, old] }),
  'GET /api/procedures': () => json(200, { data: [extraction, retired] }),
  'GET /api/recalls': () => json(200, { data: [] }),
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('AgendaPage', () => {
  it("shows today's appointments in Bucharest time", async () => {
    serve({
      ...catalog,
      'GET /api/appointments': () => json(200, { data: [booked, blocked] }),
    });
    renderAt();
    expect(screen.getByText('Se încarcă…')).toBeTruthy();
    expect(await screen.findByText('Extracție')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'miercuri, 23 decembrie 2026' }),
    ).toBeTruthy();
    expect(screen.getByText('10:00')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Popescu Ioana' }).getAttribute('href'),
    ).toBe('/patients/00000000-0000-4000-8000-000000000031');
    expect(screen.getByText('Timp rezervat')).toBeTruthy();
    expect(screen.getByText('Clinica Alfa · Anulat')).toBeTruthy();
    expect(listCalls()[0]).toBe(
      '/api/appointments?from=2026-12-22T22%3A00%3A00.000Z&to=2026-12-23T22%3A00%3A00.000Z',
    );
  });

  it('moves between days and weeks through the address', async () => {
    serve({
      ...catalog,
      'GET /api/appointments': () => json(200, { data: [] }),
    });
    const router = renderAt('/?date=2026-12-23');
    await screen.findByText('Nicio programare.');
    fireEvent.click(screen.getByRole('button', { name: 'Ziua următoare' }));
    expect(router.state.location.search).toBe('?date=2026-12-24&view=day');
    fireEvent.click(screen.getByRole('button', { name: 'Săptămână' }));
    await waitFor(() =>
      expect(screen.getAllByText('Nicio programare.')).toHaveLength(7),
    );
    expect(
      screen.getByRole('heading', { name: 'luni, 21 decembrie 2026' }),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Săptămâna anterioară' }),
    );
    expect(router.state.location.search).toBe('?date=2026-12-17&view=week');
    fireEvent.click(
      screen.getByRole('button', { name: 'Săptămâna următoare' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Azi' }));
    expect(router.state.location.search).toBe('?date=2026-12-23&view=week');
    fireEvent.click(screen.getByRole('button', { name: 'Zi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ziua anterioară' }));
    expect(router.state.location.search).toBe('?date=2026-12-22&view=day');
    expect(listCalls().at(-1)).toContain('from=2026-12-21T22');
  });

  it('ignores a malformed date in the address', async () => {
    serve({
      ...catalog,
      'GET /api/appointments': () => json(200, { data: [] }),
    });
    renderAt('/?date=mâine');
    expect(
      await screen.findByRole('heading', {
        name: 'miercuri, 23 decembrie 2026',
      }),
    ).toBeTruthy();
  });

  it('asks for a location first, and survives a failed catalog', async () => {
    serve({
      'GET /api/locations': () => Promise.reject(new TypeError('x')),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/recalls': () => json(200, { data: [] }),
      'GET /api/appointments': () => fail('internal_error', 500),
    });
    renderAt();
    expect(
      await screen.findByText(/adaugă întâi o locație activă/),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Programare nouă' }),
    ).toBeNull();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });

  it('books an appointment with a patient found by name', async () => {
    let list: unknown[] = [];
    serve({
      ...catalog,
      'GET /api/appointments': () => json(200, { data: list }),
      'POST /api/patients/search': (body) =>
        json(200, {
          data: (body as { query: string }).query === 'pop' ? [ioana] : [],
        }),
      'POST /api/appointments': () => {
        list = [booked];
        return json(201, { data: booked });
      },
    });
    renderAt();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Programare nouă' }),
    );
    const form = screen.getByRole('form', { name: 'Programare nouă' });
    // Only active locations and procedures are offered for new bookings.
    expect(within(form).queryByText('Clinica Veche')).toBeNull();
    expect(within(form).queryByText('Procedură veche')).toBeNull();
    expect(within(form).queryByLabelText('Stare')).toBeNull();

    fireEvent.change(within(form).getByLabelText('Procedură'), {
      target: { value: '00000000-0000-4000-8000-000000000021' },
    });
    expect(
      (within(form).getByLabelText('Durată (minute)') as HTMLInputElement)
        .value,
    ).toBe('45');
    fireEvent.change(within(form).getByLabelText('Ora'), {
      target: { value: '10:00' },
    });

    const search = within(form).getByLabelText('Caută pacientul');
    fireEvent.change(search, { target: { value: 'p' } });
    fireEvent.change(search, { target: { value: 'pop' } });
    fireEvent.click(
      await within(form).findByRole('button', { name: /Popescu Ioana/ }),
    );
    expect(within(form).getByText('Popescu Ioana')).toBeTruthy();

    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull());
    // The list reloads after the save.
    expect(await screen.findByText('Extracție')).toBeTruthy();
    expect(sent('POST', '/api/appointments')).toEqual({
      startsAt: '2026-12-23T08:00:00.000Z',
      durationMin: 45,
      locationId: '00000000-0000-4000-8000-000000000011',
      procedureId: '00000000-0000-4000-8000-000000000021',
      patientId: '00000000-0000-4000-8000-000000000031',
      status: 'scheduled',
    });
  });

  it('checks the form before sending', async () => {
    serve({
      ...catalog,
      'GET /api/appointments': () => json(200, { data: [] }),
      'POST /api/patients/search': () => Promise.reject(new TypeError('x')),
    });
    renderAt();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Programare nouă' }),
    );
    const form = screen.getByRole('form', { name: 'Programare nouă' });
    const save = () =>
      fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    fireEvent.change(within(form).getByLabelText('Ora'), {
      target: { value: '' },
    });
    save();
    expect(within(form).getByRole('alert').textContent).toBe(
      'Data sau ora nu sunt valide.',
    );
    fireEvent.change(within(form).getByLabelText('Ora'), {
      target: { value: '09:00' },
    });
    fireEvent.change(within(form).getByLabelText('Durată (minute)'), {
      target: { value: 'o oră' },
    });
    save();
    expect(within(form).getByRole('alert').textContent).toContain('Durata');
    // A failed patient search just shows nothing.
    fireEvent.change(within(form).getByLabelText('Caută pacientul'), {
      target: { value: 'pop' },
    });
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).endsWith('/search')),
      ).toBe(true),
    );
    expect(
      within(form).queryAllByRole('button', { name: /Popescu/ }),
    ).toHaveLength(0);
    fireEvent.click(within(form).getByRole('button', { name: 'Renunță' }));
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('edits an appointment: status, no patient, server error first', async () => {
    let answer = fail('invalid_location');
    const usingRetired = {
      ...booked,
      location: {
        id: '00000000-0000-4000-8000-000000000010',
        name: 'Clinica Veche',
        color: '#336699',
      },
      procedure: {
        id: '00000000-0000-4000-8000-000000000020',
        name: 'Procedură veche',
        line: 'surgery',
      },
    };
    serve({
      ...catalog,
      'GET /api/appointments': () => json(200, { data: [usingRetired] }),
      'PUT /api/appointments/a1': () => answer,
    });
    renderAt();
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Editează programarea de la 10:00',
      }),
    );
    const form = screen.getByRole('form', { name: 'Editează programarea' });
    // The retired location and procedure stay choosable for this one.
    expect(within(form).getByText('Clinica Veche')).toBeTruthy();
    expect(
      (within(form).getByLabelText('Durată (minute)') as HTMLInputElement)
        .value,
    ).toBe('45');
    fireEvent.change(within(form).getByLabelText('Procedură'), {
      target: { value: '00000000-0000-4000-8000-000000000021' },
    });
    // Editing keeps the length typed so far.
    expect(
      (within(form).getByLabelText('Durată (minute)') as HTMLInputElement)
        .value,
    ).toBe('45');
    fireEvent.change(within(form).getByLabelText('Stare'), {
      target: { value: 'done' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Schimbă' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'Alege o locație.',
    );
    answer = json(200, { data: booked });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull());
    expect(sent('PUT', '/api/appointments/a1')).toMatchObject({
      locationId: '00000000-0000-4000-8000-000000000010',
      procedureId: '00000000-0000-4000-8000-000000000021',
      patientId: null,
      status: 'done',
    });
  });

  it('uses the real clock by default', async () => {
    serve({
      ...catalog,
      'GET /api/appointments': () => json(200, { data: [] }),
    });
    const router = createMemoryRouter([{ path: '/', element: <AgendaPage /> }]);
    render(<RouterProvider router={router} />);
    expect(await screen.findByText('Nicio programare.')).toBeTruthy();
  });
});
