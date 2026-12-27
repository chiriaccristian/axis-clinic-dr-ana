import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { NewProcedure } from './new-procedure';

const fetchMock = vi.fn<typeof fetch>();
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const fail = (code: string, status = 400) =>
  json(status, { error: { code, message: 'x' } });

const template = (id: string, name: string, active = true) => ({
  id,
  key: id,
  name,
  active,
  version: 1,
  versionId: `v-${id}`,
  sha256: 'a'.repeat(64),
  publishedAt: '2026-12-26T10:00:00Z',
});

type Handler = (body: unknown) => Response | Promise<Response>;
function serve(routes: Record<string, Handler>) {
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`;
    const handler = routes[key];
    if (!handler) throw new Error(`unexpected ${key}`);
    return handler(init?.body ? JSON.parse(String(init.body)) : undefined);
  });
}

function renderIt() {
  const router = createMemoryRouter(
    [
      { path: '/patients/:id', element: <NewProcedure patientId="p1" /> },
      { path: '/consents/:id', element: <p>formular</p> },
    ],
    { initialEntries: ['/patients/p1'] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const openDialog = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Procedură nouă' }));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('NewProcedure', () => {
  it('picks a procedure in the pop-up and starts its consent form', async () => {
    let refuse = true;
    serve({
      'GET /api/consent-templates': () =>
        json(200, {
          data: [
            template('t0', 'Ascuns', false),
            template('t1', 'Toxină botulinică'),
            template('t2', 'Augmentare buze'),
          ],
        }),
      'POST /api/patients/p1/consents': (body) => {
        if (refuse) return fail('not_found', 404);
        expect(body).toEqual({ templateId: 't2' });
        return json(201, { data: { id: 'd9' } });
      },
    });
    const router = renderIt();
    // Nothing is loaded until the button is pressed.
    expect(fetchMock).not.toHaveBeenCalled();
    openDialog();
    const dialog = screen.getByRole('dialog', { name: 'Procedură nouă' });
    const list = await within(dialog).findByRole('list', { name: 'Proceduri' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Toxină botulinică', 'Augmentare buze']);

    fireEvent.click(
      within(list).getByRole('button', { name: 'Augmentare buze' }),
    );
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nu am găsit ce ai căutat.',
    );
    refuse = false;
    fireEvent.click(
      within(list).getByRole('button', { name: 'Augmentare buze' }),
    );
    expect(await screen.findByText('formular')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/consents/d9');
  });

  it('closes with Renunță or Escape', async () => {
    serve({ 'GET /api/consent-templates': () => json(200, { data: [] }) });
    renderIt();
    openDialog();
    expect(await screen.findByText(/Importă-le în Setări/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Renunță' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    openDialog();
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows why the procedures could not load', async () => {
    serve({
      'GET /api/consent-templates': () => fail('internal_error', 500),
    });
    renderIt();
    openDialog();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });
});
