import { SessionProvider } from '@org/dentaxlab-app-data-access-auth';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UsersPage } from './users-page';

// Fictional data only.
const tenant = {
  id: '00000000-0000-4000-8000-0000000000aa',
  name: 'Laborator Test',
  createdAt: '2026-01-01T10:00:00Z',
};
const admin = {
  id: '00000000-0000-4000-8000-000000000001',
  tenantId: null,
  role: 'super_admin',
  username: 'test.admin',
};
const manager = {
  id: '00000000-0000-4000-8000-000000000002',
  tenantId: tenant.id,
  role: 'manager',
  username: 'test.manager',
};
const users = [
  {
    ...admin,
    email: 'admin@example.test',
    status: 'active',
    lastLoginAt: '2026-01-02T08:00:00Z',
  },
  {
    ...manager,
    email: 'manager@example.test',
    status: 'active',
    lastLoginAt: null,
  },
];

type Route = (init?: RequestInit) => [number, unknown];

function fakeApi(routes: Record<string, Route>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const route = routes[`${init?.method ?? 'GET'} ${url}`];
    if (!route) throw new Error(`Unexpected request ${url}`);
    const [status, body] = route(init);
    return new Response(status === 204 ? null : JSON.stringify(body), {
      status,
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage() {
  render(
    <SessionProvider>
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>
    </SessionProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('UsersPage', () => {
  it('shows a super admin every user with their practice, and the practices panel', async () => {
    fakeApi({
      'GET /api/auth/me': () => [200, { data: admin }],
      'GET /api/users': () => [200, { data: users }],
      'GET /api/tenants': () => [200, { data: [tenant] }],
    });
    renderPage();

    const table = await screen.findByRole('table');
    expect(within(table).getByText('manager@example.test')).toBeTruthy();
    expect(within(table).getByText('Laborator Test')).toBeTruthy();
    expect(within(table).getByText('Platformă')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Laboratoare' })).toBeTruthy();
  });

  it('does not ask a manager for tenants or offer the super admin role', async () => {
    const fetchMock = fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/users': () => [200, { data: users.slice(1) }],
    });
    renderPage();

    await screen.findByRole('table');
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/tenants',
      expect.anything(),
    );
    expect(screen.queryByRole('heading', { name: 'Laboratoare' })).toBeNull();
    const roleOptions = within(screen.getByLabelText('Rol'))
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(roleOptions).toEqual(['Manager laborator', 'Tehnician']);
  });

  it('shows a manager their personalization below the users', async () => {
    fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/users': () => [200, { data: users.slice(1) }],
    });
    renderPage();

    await screen.findByRole('table');
    const section = screen.getByRole('region', { name: 'Personalizare' });
    expect(
      within(section).getByRole('radio', { name: 'Luminos' }),
    ).toBeTruthy();
    expect(
      within(section).getByRole('radio', { name: 'Automat' }),
    ).toBeTruthy();
  });

  it('invites a technician into a laboratory and shows the link when no email was sent', async () => {
    const fetchMock = fakeApi({
      'GET /api/auth/me': () => [200, { data: admin }],
      'GET /api/users': () => [200, { data: users }],
      'GET /api/tenants': () => [200, { data: [tenant] }],
      'POST /api/invitations': () => [
        201,
        {
          data: {
            id: 'i1',
            emailed: false,
            acceptUrl:
              'https://crm.example.test/accept-invitation#token=fictional',
          },
        },
      ],
    });
    renderPage();

    await screen.findByRole('table');
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'technician@example.test' },
    });
    fireEvent.change(screen.getByLabelText('Rol'), {
      target: { value: 'technician' },
    });
    fireEvent.change(screen.getByLabelText('Laborator'), {
      target: { value: tenant.id },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Trimite invitația' }));

    expect(
      await screen.findByText(
        'https://crm.example.test/accept-invitation#token=fictional',
      ),
    ).toBeTruthy();
    const call = fetchMock.mock.calls.find(
      ([url, init]) => url === '/api/invitations' && init?.method === 'POST',
    ) as unknown as [string, RequestInit];
    expect(JSON.parse(String(call[1].body))).toEqual({
      email: 'technician@example.test',
      role: 'technician',
      tenantId: tenant.id,
    });
  });

  async function sendInvitation() {
    await screen.findByRole('table');
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'technician@example.test' },
    });
    fireEvent.change(screen.getByLabelText('Rol'), {
      target: { value: 'technician' },
    });
    fireEvent.change(screen.getByLabelText('Laborator'), {
      target: { value: tenant.id },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Trimite invitația' }));
  }

  it('shows a success toast once the invitation email was sent', async () => {
    fakeApi({
      'GET /api/auth/me': () => [200, { data: admin }],
      'GET /api/users': () => [200, { data: users }],
      'GET /api/tenants': () => [200, { data: [tenant] }],
      'POST /api/invitations': () => [
        201,
        { data: { id: 'i1', emailed: true } },
      ],
    });
    renderPage();
    await sendInvitation();

    expect(
      await screen.findByText(
        'Invitația a fost trimisă cu succes la technician@example.test.',
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Închide mesajul' }));
    expect(
      screen.queryByText(
        'Invitația a fost trimisă cu succes la technician@example.test.',
      ),
    ).toBeNull();
  });

  it('shows an error toast and the link when the email provider failed', async () => {
    fakeApi({
      'GET /api/auth/me': () => [200, { data: admin }],
      'GET /api/users': () => [200, { data: users }],
      'GET /api/tenants': () => [200, { data: [tenant] }],
      'POST /api/invitations': () => [
        201,
        {
          data: {
            id: 'i1',
            emailed: false,
            emailFailed: true,
            acceptUrl:
              'https://crm.example.test/accept-invitation#token=fictional',
          },
        },
      ],
    });
    renderPage();
    await sendInvitation();

    expect(
      await screen.findByText(
        'Emailul cu invitația nu a putut fi trimis. Copiază linkul și trimite-l manual.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'https://crm.example.test/accept-invitation#token=fictional',
      ),
    ).toBeTruthy();
  });

  it('lets a super admin delete a manager only after confirming', async () => {
    const fetchMock = fakeApi({
      'GET /api/auth/me': () => [200, { data: admin }],
      'GET /api/users': () => [200, { data: users }],
      'GET /api/tenants': () => [200, { data: [tenant] }],
      [`DELETE /api/users/${manager.id}`]: () => [204, null],
    });
    renderPage();

    await screen.findByRole('table');
    // No delete button on the super admin's own row.
    expect(
      screen.queryByRole('button', { name: 'Șterge utilizatorul test.admin' }),
    ).toBeNull();

    const deleteButton = screen.getByRole('button', {
      name: 'Șterge utilizatorul test.manager',
    });
    fireEvent.click(deleteButton);
    let dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByRole('heading', {
        name: 'Ștergi managerul de laborator?',
      }),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Anulează' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalledWith(
      `/api/users/${manager.id}`,
      expect.objectContaining({ method: 'DELETE' }),
    );

    fireEvent.click(deleteButton);
    dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Da, șterge' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/users/${manager.id}`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('warns how many users go with a deleted laboratory', async () => {
    const fetchMock = fakeApi({
      'GET /api/auth/me': () => [200, { data: admin }],
      'GET /api/users': () => [200, { data: users }],
      'GET /api/tenants': () => [200, { data: [tenant] }],
      [`DELETE /api/tenants/${tenant.id}`]: () => [204, null],
    });
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Șterge laboratorul Laborator Test',
      }),
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/împreună cu 1 utilizatori/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Da, șterge' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/tenants/${tenant.id}`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('lets a super admin rename a laboratory', async () => {
    let sent: unknown;
    fakeApi({
      'GET /api/auth/me': () => [200, { data: admin }],
      'GET /api/users': () => [200, { data: users }],
      'GET /api/tenants': () => [200, { data: [tenant] }],
      [`PUT /api/tenants/${tenant.id}`]: (init) => {
        sent = JSON.parse(String(init?.body));
        return [200, { data: { ...tenant, name: 'Laborator Redenumit' } }];
      },
    });
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Redenumește laboratorul Laborator Test',
      }),
    );
    const dialog = screen.getByRole('dialog');
    const field = within(dialog).getByLabelText('Numele laboratorului');
    expect((field as HTMLInputElement).value).toBe('Laborator Test');
    fireEvent.change(field, { target: { value: 'Laborator Redenumit' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvează' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sent).toEqual({ name: 'Laborator Redenumit' });
  });

  it('shows no delete buttons to a manager', async () => {
    fakeApi({
      'GET /api/auth/me': () => [200, { data: manager }],
      'GET /api/users': () => [200, { data: users.slice(1) }],
    });
    renderPage();

    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: /^Șterge/ })).toBeNull();
  });
});
