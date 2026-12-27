import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { PatientConsents } from './patient-consents';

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
const summary = (id: string, status: string) => ({
  id,
  templateName: 'Toxină botulinică',
  version: 1,
  status,
  createdAt: '2026-12-27T09:00:00Z',
  signedAt: null,
  completedAt: null,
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
      { path: '/patients/:id', element: <PatientConsents patientId="p1" /> },
      { path: '/consents/:id', element: <p>formular</p> },
    ],
    { initialEntries: ['/patients/p1'] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('PatientConsents', () => {
  it('lists the forms, with a PDF once signed, and starts a new one', async () => {
    let refuse = true;
    serve({
      'GET /api/patients/p1/consents': () =>
        json(200, {
          data: [
            summary('d1', 'completed'),
            summary('d2', 'draft'),
            summary('d3', 'signed'),
          ],
        }),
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
    const list = await screen.findByRole('list', { name: 'Consimțăminte' });
    const items = within(list).getAllByRole('listitem');
    expect(items[0].textContent).toContain('Completat');
    expect(
      within(items[0])
        .getByRole('link', { name: 'PDF Toxină botulinică' })
        .getAttribute('href'),
    ).toBe('/api/consents/d1/pdf');
    expect(items[1].textContent).toContain('În lucru');
    expect(within(items[1]).queryByText('PDF')).toBeNull();
    expect(items[2].textContent).toContain('Semnat');

    // The post sheets: of the signed consents, with their own PDF when done.
    const post = within(
      screen.getByRole('list', { name: 'Fișe post procedură' }),
    ).getAllByRole('listitem');
    expect(post).toHaveLength(2);
    expect(post[0].textContent).toContain('Completată');
    expect(
      within(post[0]).getByRole('link', { name: /PDF/ }).getAttribute('href'),
    ).toBe('/api/consents/d1/pdf?part=post');
    expect(post[1].textContent).toContain('De completat');
    expect(within(post[1]).queryByText('PDF')).toBeNull();
    expect(within(post[0]).getByText('Deschide')).toBeTruthy();
    expect(
      within(post[1]).getByRole('link', { name: /^Continuă / }).textContent,
    ).toBe('Continuă');

    const select = screen.getByLabelText('Formular') as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual([
      'Toxină botulinică',
      'Augmentare buze',
    ]);
    fireEvent.change(select, { target: { value: 't2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Consimțământ nou' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nu am găsit ce ai căutat.',
    );
    refuse = false;
    fireEvent.click(screen.getByRole('button', { name: 'Consimțământ nou' }));
    expect(await screen.findByText('formular')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/consents/d9');
  });

  it('says when there is nothing yet, or no form to pick', async () => {
    serve({
      'GET /api/patients/p1/consents': () => json(200, { data: [] }),
      'GET /api/consent-templates': () => json(200, { data: [] }),
    });
    renderIt();
    expect(
      await screen.findByText('Niciun formular completat încă.'),
    ).toBeTruthy();
    expect(screen.getByText('Nicio fișă post procedură.')).toBeTruthy();
    expect(screen.getByText(/Importă-le în Setări/)).toBeTruthy();
  });

  it('shows why it could not load', async () => {
    serve({
      'GET /api/patients/p1/consents': () => fail('internal_error', 500),
      'GET /api/consent-templates': () => json(200, { data: [] }),
    });
    renderIt();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });
});
