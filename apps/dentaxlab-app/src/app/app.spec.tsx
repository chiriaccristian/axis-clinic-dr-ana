import { SessionProvider } from '@org/dentaxlab-app-data-access-auth';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from './app';

// Fictional accounts only.
const admin = {
  id: '00000000-0000-4000-8000-000000000001',
  tenantId: null,
  tenantName: null,
  role: 'super_admin',
  username: 'test.admin',
};
const technician = {
  id: '00000000-0000-4000-8000-000000000002',
  tenantId: '00000000-0000-4000-8000-0000000000aa',
  tenantName: 'Laborator Test',
  role: 'technician',
  username: 'test.technician',
};

type Handler = (init: RequestInit | undefined) => [number, unknown];

/** Fakes the API by path; unknown paths fail the test loudly. */
function fakeApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const handler = handlers[`${init?.method ?? 'GET'} ${url}`];
    if (!handler) throw new Error(`Unexpected request ${url}`);
    const [status, body] = handler(init);
    return new Response(JSON.stringify(body), { status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>,
  );
  return router;
}

const unauthenticated: Handler = () => [
  401,
  { error: { code: 'unauthenticated', message: 'Login required' } },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CRM app', () => {
  it('sends a visitor without a session to the login page', async () => {
    fakeApi({ 'GET /api/auth/me': unauthenticated });
    const router = renderAt('/');

    expect(
      await screen.findByRole('heading', { name: 'Autentificare' }),
    ).toBeTruthy();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('logs in and shows the works on the home page with the users link for a super admin', async () => {
    const fetchMock = fakeApi({
      'GET /api/auth/me': unauthenticated,
      'POST /api/auth/login': () => [200, { data: admin }],
      'GET /api/tenants': () => [200, { data: [] }],
    });
    renderAt('/');

    fireEvent.change(await screen.findByLabelText('Utilizator'), {
      target: { value: 'test.admin' },
    });
    fireEvent.change(screen.getByLabelText('Parolă'), {
      target: { value: 'fictional-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Intră în cont' }));

    expect(
      await screen.findByRole('heading', { name: 'Lucrări', level: 1 }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Utilizatori' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Lucrări' })).toBeNull();
    const loginCall = fetchMock.mock.calls.find(
      ([url]) => url === '/api/auth/login',
    );
    expect(JSON.parse(String(loginCall?.[1]?.body))).toEqual({
      username: 'test.admin',
      password: 'fictional-password',
    });
  });

  it('shows the server error when the password is wrong', async () => {
    fakeApi({
      'GET /api/auth/me': unauthenticated,
      'POST /api/auth/login': () => [
        401,
        { error: { code: 'invalid_credentials', message: 'x' } },
      ],
    });
    renderAt('/login');

    fireEvent.change(await screen.findByLabelText('Utilizator'), {
      target: { value: 'test.admin' },
    });
    fireEvent.change(screen.getByLabelText('Parolă'), {
      target: { value: 'wrong-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Intră în cont' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Utilizator sau parolă greșite.',
    );
  });

  it('gives a technician only their personalization on the users page', async () => {
    const fetchMock = fakeApi({
      'GET /api/auth/me': () => [200, { data: technician }],
    });
    renderAt('/users');

    expect(
      await screen.findByRole('heading', { name: 'Personalizare', level: 1 }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Personalizare' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Utilizatori' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Utilizatori' })).toBeNull();
    // No user list is requested for a technician.
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/auth/me']);
  });

  it('sends the old works list address to the home page, keeping the month', async () => {
    fakeApi({ 'GET /api/auth/me': () => [200, { data: technician }] });
    const router = renderAt('/works?month=2026-11');

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(router.state.location.search).toBe('?month=2026-11');
  });

  it('shows the laboratory name next to the app name', async () => {
    fakeApi({ 'GET /api/auth/me': () => [200, { data: technician }] });
    renderAt('/users');
    expect(await screen.findByText('Laborator Test')).toBeTruthy();
  });

  it('switches to the dark theme from the users page and remembers the choice', async () => {
    localStorage.removeItem('dentaxlab.theme');
    fakeApi({ 'GET /api/auth/me': () => [200, { data: technician }] });
    renderAt('/users');

    const light = await screen.findByRole('radio', { name: 'Luminos' });
    expect((light as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Întunecat' }));

    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('dark'),
    );
    expect(localStorage.getItem('dentaxlab.theme')).toBe('dark');
    localStorage.removeItem('dentaxlab.theme');
    delete document.documentElement.dataset.theme;
  });
});
