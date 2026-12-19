import { SessionProvider } from '@org/dentaxlab-app-data-access-auth';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { EditWorkPage, NewWorkPage, WorkDetailPage } from './work-pages';
import { WorksPage } from './works-page';

// Fictional data only.
const tenantId = '00000000-0000-4000-8000-0000000000aa';
const manager = {
  id: '00000000-0000-4000-8000-000000000002',
  tenantId,
  tenantName: 'Laborator Test',
  role: 'manager',
  username: 'test.manager',
};
const technician = {
  ...manager,
  id: '00000000-0000-4000-8000-0000000000e1',
  role: 'technician',
  username: 'tehnician.test',
};
const doctorRow = {
  id: '00000000-0000-4000-8000-0000000000d1',
  tenantId,
  name: 'Dr. Test Unu',
  clinic: null,
  city: null,
  phone: null,
  email: null,
  notes: null,
  active: true,
  createdAt: '2026-01-01T10:00:00Z',
  updatedAt: '2026-01-01T10:00:00Z',
};
const serviceRow = {
  id: '00000000-0000-4000-8000-0000000000a1',
  tenantId,
  name: 'Coroană test',
  description: null,
  category: null,
  priceBani: 30000,
  active: true,
  createdAt: '2026-01-01T10:00:00Z',
  updatedAt: '2026-01-01T10:00:00Z',
};

function work(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    tenantId,
    doctorId: 'd1',
    doctorName: 'Dr. Test Unu',
    patientName: 'Pacient Fictiv',
    receivedOn: '2026-12-03',
    dueOn: null,
    deliveredOn: null,
    shade: 'A2',
    status: 'received',
    paymentStatus: 'unpaid',
    items: [
      {
        id: `${id}-i`,
        serviceId: 's1',
        serviceName: 'Coroană test',
        quantity: 2,
        unitPriceBani: 30000,
      },
    ],
    technicians: [],
    fileCount: 0,
    adjustmentBani: 0,
    adjustmentReason: null,
    totalBani: 60000,
    notes: null,
    createdAt: '2026-12-03T10:00:00Z',
    updatedAt: '2026-12-03T10:00:00Z',
    ...extra,
  };
}

type Route = (init?: RequestInit) => [number, unknown];

function fakeApi(routes: Record<string, Route>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    const route =
      routes[key] ??
      Object.entries(routes).find(
        ([pattern]) =>
          pattern.endsWith('*') && key.startsWith(pattern.slice(0, -1)),
      )?.[1];
    if (!route) throw new Error(`Unexpected request ${key}`);
    const [status, body] = route(init);
    return new Response(status === 204 ? null : JSON.stringify(body), {
      status,
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage(path = '/') {
  const router = createMemoryRouter(
    [
      { path: '/', element: <WorksPage /> },
      { path: '/works/new', element: <NewWorkPage /> },
      { path: '/works/:id', element: <WorkDetailPage /> },
      { path: '/works/:id/edit', element: <EditWorkPage /> },
    ],
    { initialEntries: [path] },
  );
  render(
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>,
  );
  return router;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('WorksPage', () => {
  it('shows the month with totals and filters by payment', async () => {
    fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/works?month=2026-12': () => [
        200,
        {
          data: [
            work('w1'),
            work('w2', {
              doctorName: 'Dr. Test Doi',
              doctorId: 'd2',
              patientName: null,
              paymentStatus: 'paid',
              totalBani: 25000,
            }),
          ],
        },
      ],
    });
    renderPage();
    expect(await screen.findByText('Decembrie 2026')).toBeTruthy();
    const totals = (await screen.findByText('De încasat')).closest('div');
    expect(within(totals as HTMLElement).getByText(/600,00/)).toBeTruthy();
    expect(screen.getByText(/850,00/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Plată'), {
      target: { value: 'paid' },
    });
    expect(screen.queryByText('Pacient Fictiv')).toBeNull();
    expect(screen.getByRole('cell', { name: 'Dr. Test Doi' })).toBeTruthy();
    expect(screen.getByText('Totalurile țin cont de filtre.')).toBeTruthy();
  });

  it('moves to the previous month', async () => {
    const api = fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/works?month=2026-12': () => [200, { data: [] }],
      'GET /api/works?month=2026-11': () => [200, { data: [work('w1')] }],
    });
    renderPage();
    await screen.findByText('Nicio lucrare în această lună.');
    fireEvent.click(screen.getByRole('button', { name: 'Luna anterioară' }));
    await screen.findByText('Noiembrie 2026');
    await screen.findByText('Pacient Fictiv');
    expect(
      api.mock.calls.some(([url]) => String(url).includes('Pacient')),
    ).toBe(false);
  });

  it('records a new work, then shows its printable QR label', async () => {
    let sent: Record<string, unknown> = {};
    fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/works/w1': () => [200, { data: work('w1') }],
      'GET /api/doctors?all=1': () => [
        200,
        {
          data: [
            {
              id: '00000000-0000-4000-8000-0000000000d1',
              tenantId,
              name: 'Dr. Test Unu',
              clinic: null,
              city: null,
              phone: null,
              email: null,
              notes: null,
              active: true,
              createdAt: '2026-01-01T10:00:00Z',
              updatedAt: '2026-01-01T10:00:00Z',
            },
          ],
        },
      ],
      'GET /api/services?all=1': () => [
        200,
        {
          data: [
            {
              id: '00000000-0000-4000-8000-0000000000a1',
              tenantId,
              name: 'Coroană test',
              description: null,
              category: null,
              priceBani: 30000,
              active: true,
              createdAt: '2026-01-01T10:00:00Z',
              updatedAt: '2026-01-01T10:00:00Z',
            },
          ],
        },
      ],
      'GET /api/works/team': () => [
        200,
        {
          data: [
            {
              id: '00000000-0000-4000-8000-0000000000e1',
              username: 'tehnician.test',
              role: 'technician',
            },
          ],
        },
      ],
      'POST /api/works': (init) => {
        sent = JSON.parse(String(init?.body));
        return [201, { data: work('w1') }];
      },
    });
    const router = renderPage('/works/new');
    await screen.findByText('Servicii');
    fireEvent.change(screen.getByLabelText('Medic'), {
      target: { value: '00000000-0000-4000-8000-0000000000d1' },
    });
    fireEvent.change(screen.getByLabelText('Serviciu'), {
      target: { value: '00000000-0000-4000-8000-0000000000a1' },
    });
    expect(
      (screen.getByLabelText('Preț / element (lei)') as HTMLInputElement).value,
    ).toBe('300');
    fireEvent.change(screen.getByLabelText('Elemente'), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByLabelText('Reducere (−) sau adaos (lei)'), {
      target: { value: '-50' },
    });
    expect(screen.getByText(/850,00/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('tehnician.test'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvează lucrarea' }));

    await screen.findByText(/Lucrarea a fost salvată/);
    expect(router.state.location.pathname).toBe('/works/w1');
    expect(
      screen.getByRole('img', { name: 'Cod QR al lucrării W1' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Printează eticheta' }),
    ).toBeTruthy();
    expect(sent).toMatchObject({
      doctorId: '00000000-0000-4000-8000-0000000000d1',
      receivedOn: '2026-12-11',
      items: [
        {
          serviceId: '00000000-0000-4000-8000-0000000000a1',
          quantity: 3,
          unitPriceBani: 30000,
        },
      ],
      technicianIds: ['00000000-0000-4000-8000-0000000000e1'],
      adjustmentBani: -5000,
    });
  });

  it('lets a technician change the stage, without editing', async () => {
    let body: unknown;
    fakeApi({
      'GET /api/auth/me': () => [200, { data: technician }],
      'GET /api/works?month=2026-12': () => [200, { data: [work('w1')] }],
      'GET /api/works/w1': () => [200, { data: work('w1') }],
      'PUT /api/works/w1/status': (init) => {
        body = JSON.parse(String(init?.body));
        return [200, { data: work('w1', { status: 'ready' }) }];
      },
    });
    renderPage();
    await screen.findByText('Pacient Fictiv');
    expect(screen.getByRole('button', { name: '+ Lucrare nouă' })).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Deschide lucrarea din 03.12.2026 pentru Dr. Test Unu',
      }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Mută în: Gata' }),
    );
    await waitFor(() => expect(body).toEqual({ status: 'ready' }));
    expect(
      await screen.findByRole('button', { name: 'Mută în: Primită' }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Modifică lucrarea' }),
    ).toBeNull();
    expect(
      screen.getByRole('img', { name: 'Cod QR al lucrării W1' }),
    ).toBeTruthy();
  });

  it('lets a technician record a work for a new doctor, at catalog prices', async () => {
    let sent: Record<string, unknown> = {};
    let doctorSent: unknown;
    fakeApi({
      'GET /api/auth/me': () => [200, { data: technician }],
      'GET /api/works/w1': () => [200, { data: work('w1') }],
      'GET /api/doctors?all=1': () => [200, { data: [] }],
      'GET /api/services?all=1': () => [200, { data: [serviceRow] }],
      'GET /api/works/team': () => [
        200,
        {
          data: [
            {
              id: technician.id,
              username: 'tehnician.test',
              role: 'technician',
            },
          ],
        },
      ],
      'POST /api/doctors': (init) => {
        doctorSent = JSON.parse(String(init?.body));
        return [201, { data: { ...doctorRow, name: 'Dr. Test Nou' } }];
      },
      'POST /api/works': (init) => {
        sent = JSON.parse(String(init?.body));
        return [201, { data: work('w1') }];
      },
    });
    renderPage('/works/new');
    await screen.findByText(/Nu există încă medici/);
    fireEvent.click(screen.getByRole('button', { name: '+ Medic nou' }));
    fireEvent.change(screen.getByLabelText('Numele medicului'), {
      target: { value: 'Dr. Test Nou' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Adaugă medicul' }));
    await waitFor(() =>
      expect((screen.getByLabelText('Medic') as HTMLSelectElement).value).toBe(
        doctorRow.id,
      ),
    );
    expect(doctorSent).toEqual({ name: 'Dr. Test Nou' });

    fireEvent.change(screen.getByLabelText('Serviciu'), {
      target: { value: serviceRow.id },
    });
    const price = screen.getByLabelText(
      'Preț / element (lei)',
    ) as HTMLInputElement;
    expect(price.readOnly).toBe(true);
    expect(price.value).toBe('300');
    expect(screen.queryByLabelText('Plată')).toBeNull();
    expect(screen.queryByLabelText('Reducere (−) sau adaos (lei)')).toBeNull();
    expect(
      (screen.getByLabelText('tehnician.test') as HTMLInputElement).checked,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Salvează lucrarea' }));

    await screen.findByText(/Lucrarea a fost salvată/);
    expect(sent).toMatchObject({
      doctorId: doctorRow.id,
      items: [{ serviceId: serviceRow.id, quantity: 1, unitPriceBani: null }],
      technicianIds: [technician.id],
    });
  });

  it('lets a technician join a work someone else is on, then leave it', async () => {
    const other = { userId: 'other', username: 'alt.tehnician' };
    const me = { userId: technician.id, username: 'tehnician.test' };
    fakeApi({
      'GET /api/auth/me': () => [200, { data: technician }],
      'GET /api/works/w1': () => [
        200,
        { data: work('w1', { technicians: [other] }) },
      ],
      'POST /api/works/w1/technicians/me': () => [
        200,
        { data: work('w1', { technicians: [other, me] }) },
      ],
      'DELETE /api/works/w1/technicians/me': () => [
        200,
        { data: work('w1', { technicians: [other] }) },
      ],
    });
    renderPage('/works/w1');
    await screen.findByText('alt.tehnician');
    fireEvent.click(screen.getByRole('button', { name: 'Mă trec pe lucrare' }));
    await screen.findByText('alt.tehnician, tehnician.test');
    fireEvent.click(
      screen.getByRole('button', { name: 'Mă scot de pe lucrare' }),
    );
    await screen.findByText('alt.tehnician');
  });

  it('tells a technician when a work already has three people', async () => {
    const team = ['a', 'b', 'c'].map((u) => ({ userId: u, username: u }));
    fakeApi({
      'GET /api/auth/me': () => [200, { data: technician }],
      'GET /api/works/w1': () => [
        200,
        { data: work('w1', { technicians: team }) },
      ],
    });
    renderPage('/works/w1');
    const join = await screen.findByRole('button', {
      name: 'Mă trec pe lucrare',
    });
    expect((join as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/deja 3 tehnicieni/)).toBeTruthy();
  });

  it('opens a work straight from its QR link', async () => {
    fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/works/w1': () => [200, { data: work('w1') }],
    });
    renderPage('/works/w1');
    expect(
      await screen.findByRole('img', { name: 'Cod QR al lucrării W1' }),
    ).toBeTruthy();
    expect(screen.getAllByText('Pacient Fictiv').length).toBeGreaterThan(0);
    expect(
      screen.getByRole('button', { name: 'Modifică lucrarea' }),
    ).toBeTruthy();
  });
});
