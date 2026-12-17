import { SessionProvider } from '@org/dentaxlab-app-data-access-auth';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DoctorsPage } from './doctors-page';

// Fictional data only.
const tenantId = '00000000-0000-4000-8000-0000000000aa';
const manager = {
  id: '00000000-0000-4000-8000-000000000002',
  tenantId,
  role: 'manager',
  username: 'test.manager',
};
const technician = { ...manager, id: 'tech', role: 'technician' };

function doctor(
  id: string,
  name: string,
  extra: Partial<{
    clinic: string;
    city: string;
    phone: string;
    active: boolean;
  }> = {},
) {
  return {
    id,
    tenantId,
    name,
    clinic: extra.clinic ?? null,
    city: extra.city ?? null,
    phone: extra.phone ?? null,
    email: null,
    notes: null,
    active: extra.active ?? true,
    createdAt: '2026-01-01T10:00:00Z',
    updatedAt: '2026-01-01T10:00:00Z',
  };
}

type Route = (init?: RequestInit) => [number, unknown];

function fakeApi(routes: Record<string, Route>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const route = routes[`${init?.method ?? 'GET'} ${url}`];
    if (!route) throw new Error(`Unexpected request ${url}`);
    const [status, body] = route(init);
    return new Response(JSON.stringify(body), { status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage() {
  return render(
    <MemoryRouter>
      <SessionProvider>
        <DoctorsPage />
      </SessionProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('DoctorsPage', () => {
  it('shows a technician the list with tap-to-call, read-only', async () => {
    fakeApi({
      'GET /api/auth/me': () => [200, { data: technician }],
      'GET /api/doctors': () => [
        200,
        { data: [doctor('1', 'Dr. Test Unu', { phone: '0700 000 001' })] },
      ],
    });
    renderPage();
    await screen.findByText('Dr. Test Unu');
    expect(
      screen
        .getByRole('link', { name: 'Sună la 0700 000 001' })
        .getAttribute('href'),
    ).toBe('tel:0700000001');
    expect(
      screen.queryByRole('button', { name: /Modifică datele/ }),
    ).toBeNull();
    expect(screen.queryByText('Adaugă un medic')).toBeNull();
  });

  it('filters by name, clinic or city', async () => {
    fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/doctors?all=1': () => [
        200,
        {
          data: [
            doctor('1', 'Dr. Test Unu', { city: 'Brăila' }),
            doctor('2', 'Dr. Test Doi', { clinic: 'Clinica Exemplu' }),
          ],
        },
      ],
    });
    renderPage();
    await screen.findByText('Dr. Test Unu');
    const search = screen.getByLabelText('Caută după nume, clinică sau oraș');
    fireEvent.change(search, { target: { value: 'braila' } });
    expect(screen.queryByText('Dr. Test Doi')).toBeNull();
    expect(screen.getByText('Dr. Test Unu')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'exemplu' } });
    expect(screen.getByText('Dr. Test Doi')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'nimeni' } });
    expect(
      screen.getByText('Niciun medic nu se potrivește căutării.'),
    ).toBeTruthy();
  });

  it('previews a pasted column of names and imports the new ones', async () => {
    let imported: unknown;
    fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/doctors?all=1': () => [
        200,
        { data: [doctor('1', 'Dr. Test Unu')] },
      ],
      'POST /api/doctors/import': (init) => {
        imported = JSON.parse(String(init?.body));
        return [200, { data: { created: 2, existing: 1 } }];
      },
    });
    renderPage();
    await screen.findByText('Importă lista de medici');
    fireEvent.change(screen.getByLabelText('Lista de medici'), {
      target: {
        value: [
          'Lista Doctori',
          'dr. test unu',
          'Dr. Nou Unu',
          'Clinica Nouă',
          'DR. NOU UNU',
        ].join('\n'),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verifică lista' }));
    expect(screen.getByText('2 medici noi, 1 există deja.')).toBeTruthy();
    expect(screen.getByText(/Nume repetate în listă \(1\)/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Adaugă medicii noi' }));
    await screen.findByText(/Import reușit: 2 medici noi/);
    expect(imported).toEqual({
      names: ['dr. test unu', 'Dr. Nou Unu', 'Clinica Nouă'],
    });
  });

  it('adds a doctor and shows server errors', async () => {
    let created: unknown;
    fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/doctors?all=1': () => [200, { data: [] }],
      'POST /api/doctors': (init) => {
        created = JSON.parse(String(init?.body));
        return [
          400,
          { error: { code: 'invalid_phone', message: 'Invalid input' } },
        ];
      },
    });
    renderPage();
    const panel = (await screen.findByText('Adaugă un medic')).closest(
      'section',
    );
    if (!panel) throw new Error('panel missing');
    fireEvent.change(within(panel).getByLabelText('Nume (ex. Dr. Popescu)'), {
      target: { value: 'Dr. Test Nou' },
    });
    fireEvent.change(within(panel).getByLabelText('Telefon (opțional)'), {
      target: { value: 'abc' },
    });
    fireEvent.click(
      within(panel).getByRole('button', { name: 'Adaugă medicul' }),
    );
    await waitFor(() =>
      expect(created).toMatchObject({ name: 'Dr. Test Nou', phone: 'abc' }),
    );
    expect(
      await screen.findByText('Numărul de telefon nu este valid.'),
    ).toBeTruthy();
  });
});
