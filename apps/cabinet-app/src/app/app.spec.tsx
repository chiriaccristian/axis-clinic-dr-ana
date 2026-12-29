import { SessionProvider } from '@org/cabinet-app-data-access';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { App, routes } from './app';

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

function loggedIn() {
  fetchMock.mockImplementation(async (input) => {
    const path = String(input);
    if (path === '/api/auth/me') return json(200, { data: user });
    if (path === '/api/auth/logout') return new Response(null, { status: 204 });
    return json(404, { error: { code: 'not_found', message: 'x' } });
  });
}

async function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>,
  );
  await screen.findByRole('navigation', { name: 'Navigare principală' });
  return router;
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  loggedIn();
});

afterEach(() => vi.unstubAllGlobals());

describe('App', () => {
  it('opens on the agenda with the four sections in the navigation', async () => {
    await renderAt('/');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Agenda' }),
    ).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'Navigare principală' });
    const names = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(names).toEqual(['Agenda', 'Pacienți', 'Buget', 'Setări']);
    expect(
      within(nav).getByRole('link', { name: 'Agenda' }).className,
    ).toContain('text-wine');
  });

  it('moves between sections from the navigation', async () => {
    const router = await renderAt('/');
    const nav = screen.getByRole('navigation', { name: 'Navigare principală' });

    fireEvent.click(within(nav).getByRole('link', { name: 'Pacienți' }));
    expect(router.state.location.pathname).toBe('/patients');
    expect(screen.getByRole('heading', { name: 'Pacienți' })).toBeTruthy();

    fireEvent.click(within(nav).getByRole('link', { name: 'Buget' }));
    expect(
      screen.getByRole('heading', { name: 'Încasări și cheltuieli' }),
    ).toBeTruthy();

    fireEvent.click(within(nav).getByRole('link', { name: 'Setări' }));
    expect(screen.getByRole('heading', { name: 'Setări' })).toBeTruthy();
    expect(
      within(nav).getByRole('link', { name: 'Agenda' }).className,
    ).toContain('text-muted');
  });

  it('shows a not-found page with a way back for unknown addresses', async () => {
    const router = await renderAt('/nothing-here');

    expect(
      screen.getByRole('heading', { name: 'Pagina nu există' }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Înapoi la agendă' }));
    expect(router.state.location.pathname).toBe('/');
  });

  it('shows the doctor name from Settings next to the logo', async () => {
    fetchMock.mockImplementation(async (input) => {
      const path = String(input);
      if (path === '/api/auth/me') return json(200, { data: user });
      if (path === '/api/settings/practice')
        return json(200, { data: { doctorName: 'Dr. Exemplu Medic' } });
      return json(404, { error: { code: 'not_found', message: 'x' } });
    });
    await renderAt('/');

    const banner = screen.getByRole('banner');
    expect(await within(banner).findByText('Dr. Exemplu Medic')).toBeTruthy();
    expect(
      within(banner).getByRole('link', { name: 'Cabinet Dr. Exemplu Medic' }),
    ).toBeTruthy();
  });

  it('reloads the whole app from the agenda when the logo is tapped', async () => {
    const router = await renderAt('/patients');
    const logo = within(screen.getByRole('banner')).getByRole('link', {
      name: /^Cabinet/,
    });
    expect(logo.getAttribute('href')).toBe('/');
    // A real page load, not a move inside the app: the router stays put.
    // jsdom cannot load pages, so the browser's own step is held back last.
    const hold = (e: Event) => e.preventDefault();
    window.addEventListener('click', hold);
    fireEvent.click(logo);
    window.removeEventListener('click', hold);
    expect(router.state.location.pathname).toBe('/patients');
  });

  it('logs out and sends the user to the login page', async () => {
    const router = await renderAt('/patients');

    fireEvent.click(screen.getByRole('button', { name: 'Ieșire' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('renders with the browser router and its own session', async () => {
    render(<App />);
    expect(await screen.findByRole('link', { name: 'Cabinet' })).toBeTruthy();
  });
});
