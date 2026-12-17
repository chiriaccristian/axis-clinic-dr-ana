import { SessionProvider } from '@org/dentaxlab-app-data-access-auth';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ServicesPage } from './services-page';

// Fictional data only.
const tenantId = '00000000-0000-4000-8000-0000000000aa';
const manager = {
  id: '00000000-0000-4000-8000-000000000002',
  tenantId,
  role: 'manager',
  username: 'test.manager',
};
const technician = { ...manager, id: 'tech', role: 'technician' };

function service(
  id: string,
  name: string,
  priceBani: number | null,
  active = true,
) {
  return {
    id,
    tenantId,
    name,
    description: null,
    category: null,
    priceBani,
    active,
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
        <ServicesPage />
      </SessionProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ServicesPage', () => {
  it('shows a technician the active catalog, read-only', async () => {
    fakeApi({
      'GET /api/auth/me': () => [200, { data: technician }],
      'GET /api/services': () => [
        200,
        { data: [service('1', 'Coroană test', 21000)] },
      ],
    });
    renderPage();
    expect(await screen.findAllByText('Coroană test')).not.toHaveLength(0);
    expect(screen.getAllByText(/210,00/).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('button', { name: /Modifică serviciul/ }),
    ).toBeNull();
    expect(screen.queryByText('Adaugă un serviciu')).toBeNull();
  });

  it('previews a pasted price list and imports it', async () => {
    let imported: unknown;
    const catalog = [
      service('1', 'CMC', 18000),
      service('2', 'Gutieră test', 15000),
    ];
    fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/services?all=1': () => [200, { data: catalog }],
      'POST /api/services/import': (init) => {
        imported = JSON.parse(String(init?.body));
        return [200, { data: { created: 1, updated: 1, unchanged: 1 } }];
      },
    });
    renderPage();
    await screen.findByText('Importă lista de prețuri');

    fireEvent.change(screen.getByLabelText('Lista de prețuri'), {
      target: {
        value: [
          'Lista Preturi',
          'Cmc\t180',
          'Gutieră test\t150',
          'CMC\t210',
          'Model test\t25',
        ].join('\n'),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verifică lista' }));

    expect(
      screen.getByText('1 servicii noi, 1 cu preț schimbat, 1 neschimbate.'),
    ).toBeTruthy();
    expect(screen.getByText(/Nume repetate în listă/)).toBeTruthy();
    expect(screen.getByText(/Rânduri ignorate \(1\)/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Aplică importul' }));
    await screen.findByText(/Import reușit: 1 servicii noi/);
    expect(imported).toEqual({
      items: [
        { name: 'Gutieră test', priceBani: 15000 },
        { name: 'CMC', priceBani: 21000 },
        { name: 'Model test', priceBani: 2500 },
      ],
    });
  });

  it('adds a service with a decimal price', async () => {
    let created: unknown;
    fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/services?all=1': () => [200, { data: [] }],
      'POST /api/services': (init) => {
        created = JSON.parse(String(init?.body));
        return [201, { data: service('9', 'Nou', 21050) }];
      },
    });
    renderPage();
    const panel = (await screen.findByText('Adaugă un serviciu')).closest(
      'section',
    );
    if (!panel) throw new Error('panel missing');
    fireEvent.change(within(panel).getByLabelText('Denumire'), {
      target: { value: 'Lucrare test' },
    });
    fireEvent.change(within(panel).getByLabelText('Preț pe element, lei'), {
      target: { value: '210,50' },
    });
    fireEvent.click(
      within(panel).getByRole('button', { name: 'Adaugă serviciul' }),
    );
    await waitFor(() =>
      expect(created).toEqual({
        name: 'Lucrare test',
        category: '',
        description: '',
        priceBani: 21050,
      }),
    );
  });

  it('refuses a price it cannot read', async () => {
    const fetchMock = fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/services?all=1': () => [200, { data: [] }],
    });
    renderPage();
    const panel = (await screen.findByText('Adaugă un serviciu')).closest(
      'section',
    );
    if (!panel) throw new Error('panel missing');
    fireEvent.change(within(panel).getByLabelText('Denumire'), {
      target: { value: 'Lucrare test' },
    });
    fireEvent.change(within(panel).getByLabelText('Preț pe element, lei'), {
      target: { value: 'zece' },
    });
    fireEvent.click(
      within(panel).getByRole('button', { name: 'Adaugă serviciul' }),
    );
    expect(await screen.findByText(/Prețul nu este valid/)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
