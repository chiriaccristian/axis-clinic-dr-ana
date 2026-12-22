import { SessionProvider } from '@org/cabinet-app-data-access';
import { act, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import type { GoogleIdentityApi } from './google-identity';
import { LoginPage } from './login-page';
import { RequireAuth } from './require-auth';

const fetchMock = vi.fn<typeof fetch>();
const user = {
  id: 'u1',
  tenantId: 't1',
  role: 'owner',
  email: 'doctor@example.com',
  name: 'Dr. Test',
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Answers by path; `/auth/me` is anonymous unless told otherwise. */
function api(routes: Record<string, () => Response>) {
  fetchMock.mockImplementation(async (input) => {
    const path = String(input).replace('/api', '');
    const route = routes[path];
    if (route) return route();
    if (path === '/auth/me')
      return json(401, { error: { code: 'unauthenticated', message: 'x' } });
    return json(404, { error: { code: 'not_found', message: 'x' } });
  });
}

function fakeGoogle() {
  let callback: (response: { credential: string }) => void = () => undefined;
  const google: GoogleIdentityApi = {
    accounts: {
      id: {
        initialize: vi.fn((options) => {
          callback = options.callback;
        }),
        renderButton: vi.fn((parent: HTMLElement) => {
          parent.textContent = 'Google';
        }),
      },
    },
  };
  return { google, signIn: (credential: string) => callback({ credential }) };
}

function renderLogin(
  loadGoogle: () => Promise<GoogleIdentityApi>,
  from?: string,
) {
  const router = createMemoryRouter(
    [
      { path: '/login', element: <LoginPage loadGoogle={loadGoogle} /> },
      {
        path: '/patients',
        element: (
          <RequireAuth>
            <p>Pacienți privați</p>
          </RequireAuth>
        ),
      },
      { path: '/', element: <p>Acasă</p> },
    ],
    { initialEntries: [{ pathname: '/login', state: from ? { from } : null }] },
  );
  render(
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>,
  );
  return router;
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('LoginPage', () => {
  it('shows the Google button with the app client ID and logs in', async () => {
    const { google, signIn } = fakeGoogle();
    api({
      '/auth/config': () =>
        json(200, { data: { googleClientId: 'client-id' } }),
      '/auth/google': () => json(200, { data: user }),
    });
    const router = renderLogin(async () => google, '/patients');

    expect(
      screen.getByRole('heading', { name: 'Intră în cabinet' }),
    ).toBeTruthy();
    expect(screen.getByText('Se încarcă butonul Google…')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Google')).toBeTruthy());
    expect(google.accounts.id.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: 'client-id' }),
    );
    expect(screen.queryByText('Se încarcă butonul Google…')).toBeNull();

    act(() => signIn('credential'));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/patients'),
    );
    expect(screen.getByText('Pacienți privați')).toBeTruthy();
  });

  it('says when the account has no access', async () => {
    const { google, signIn } = fakeGoogle();
    api({
      '/auth/config': () => json(200, { data: { googleClientId: 'id' } }),
      '/auth/google': () =>
        json(403, { error: { code: 'not_allowed', message: 'x' } }),
    });
    renderLogin(async () => google);
    await waitFor(() => expect(screen.getByText('Google')).toBeTruthy());

    act(() => signIn('credential'));
    expect(
      await screen.findByText('Contul acesta Google nu are acces la cabinet.'),
    ).toBeTruthy();
  });

  it('says when the network fails during login', async () => {
    const { google, signIn } = fakeGoogle();
    api({
      '/auth/config': () => json(200, { data: { googleClientId: 'id' } }),
      '/auth/google': () => {
        throw new TypeError('offline');
      },
    });
    renderLogin(async () => google);
    await waitFor(() => expect(screen.getByText('Google')).toBeTruthy());

    act(() => signIn('credential'));
    expect(
      await screen.findByText('Nu există conexiune la internet.'),
    ).toBeTruthy();
  });

  it('says when the Google button cannot load', async () => {
    api({
      '/auth/config': () => json(200, { data: { googleClientId: 'id' } }),
    });
    renderLogin(() => Promise.reject(new Error('blocked')));

    expect(
      await screen.findByText(/Butonul Google nu s-a putut încărca/),
    ).toBeTruthy();
  });

  it('does nothing when it is left before Google loads', async () => {
    const { google } = fakeGoogle();
    let resolve: (api: GoogleIdentityApi) => void = () => undefined;
    api({
      '/auth/config': () => json(200, { data: { googleClientId: 'id' } }),
    });
    const router = renderLogin(
      () => new Promise<GoogleIdentityApi>((r) => (resolve = r)),
    );
    await act(() => router.navigate('/'));
    await act(async () => resolve(google));
    expect(google.accounts.id.initialize).not.toHaveBeenCalled();
  });

  it('does nothing when it is left before a load failure', async () => {
    let reject: (err: Error) => void = () => undefined;
    api({
      '/auth/config': () => json(200, { data: { googleClientId: 'id' } }),
    });
    const router = renderLogin(
      () => new Promise<GoogleIdentityApi>((_, r) => (reject = r)),
    );
    await act(() => router.navigate('/'));
    await act(async () => reject(new Error('late')));
    expect(screen.getByText('Acasă')).toBeTruthy();
  });
});

describe('RequireAuth', () => {
  it('sends a visitor without a session to the login page, keeping the address', async () => {
    api({});
    const router = createMemoryRouter(
      [
        {
          path: '/patients',
          element: (
            <RequireAuth>
              <p>Pacienți privați</p>
            </RequireAuth>
          ),
        },
        { path: '/login', element: <p>Login</p> },
      ],
      { initialEntries: ['/patients?q=1'] },
    );
    render(
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>,
    );

    expect(screen.getByText('Se verifică sesiunea…')).toBeTruthy();
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.state).toEqual({ from: '/patients?q=1' });
  });
});
