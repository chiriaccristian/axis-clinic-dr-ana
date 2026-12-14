import { SessionProvider } from '@org/crm-data-access-auth';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom';
import { cameraProblem } from './qr-scanner';
import { QuickActions } from './quick-actions';

// Fictional data only.
const tenantId = '00000000-0000-4000-8000-0000000000aa';
const manager = {
  id: '00000000-0000-4000-8000-000000000002',
  tenantId,
  tenantName: 'Laborator Test',
  role: 'manager',
  username: 'test.manager',
};

function signedInAs(user: Record<string, unknown>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () => new Response(JSON.stringify({ data: user }), { status: 200 }),
    ),
  );
}

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <>
            <Outlet />
            <QuickActions />
          </>
        ),
        children: [
          { index: true, element: <p>Acasă</p> },
          { path: 'works', element: <p>Lista</p> },
          { path: 'works/new', element: <p>Formular nou</p> },
          { path: 'works/:id', element: <p>Detaliu lucrare</p> },
        ],
      },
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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('QuickActions', () => {
  it('lets a manager add a work from the menu', async () => {
    signedInAs(manager);
    const router = renderAt('/');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Acțiuni rapide' }),
    );
    expect(
      screen.getByRole('button', { name: 'Scanează cod QR' }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Adaugă lucrare' }));
    expect(await screen.findByText('Formular nou')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/works/new');
    // Hidden on the form, where it would cover the save button.
    expect(screen.queryByRole('button', { name: 'Acțiuni rapide' })).toBeNull();
  });

  it('offers a technician only the scanner', async () => {
    signedInAs({ ...manager, role: 'technician' });
    renderAt('/works');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Acțiuni rapide' }),
    );
    expect(
      screen.getByRole('button', { name: 'Scanează cod QR' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Adaugă lucrare' })).toBeNull();
  });

  it('lets a super admin add only inside a chosen laboratory', async () => {
    signedInAs({
      ...manager,
      tenantId: null,
      tenantName: null,
      role: 'super_admin',
    });
    const router = renderAt(`/works?lab=${tenantId}`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Acțiuni rapide' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Adaugă lucrare' }));
    await screen.findByText('Formular nou');
    expect(router.state.location.search).toBe(`?lab=${tenantId}`);
  });

  it('explains when the camera permission is refused', async () => {
    signedInAs(manager);
    vi.stubGlobal('isSecureContext', true);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => {
          throw new DOMException('denied', 'NotAllowedError');
        }),
      },
    });
    renderAt('/');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Acțiuni rapide' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Scanează cod QR' }));
    expect(
      await screen.findByText('Nu ai permis accesul la cameră.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Închide' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks for https when the camera API is missing', async () => {
    signedInAs(manager);
    vi.stubGlobal('isSecureContext', false);
    renderAt('/');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Acțiuni rapide' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Scanează cod QR' }));
    expect(
      await screen.findByText(/conexiune securizată \(https\)/),
    ).toBeTruthy();
  });
});

describe('cameraProblem', () => {
  it('maps browser errors to messages', () => {
    expect(cameraProblem(new DOMException('', 'NotAllowedError'))).toBe(
      'denied',
    );
    expect(cameraProblem(new DOMException('', 'NotFoundError'))).toBe(
      'noCamera',
    );
    expect(cameraProblem(new DOMException('', 'NotReadableError'))).toBe(
      'busy',
    );
    expect(cameraProblem(new Error('x'))).toBe('generic');
  });
});
