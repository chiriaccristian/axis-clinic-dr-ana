import { render, screen, within } from '@testing-library/react';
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

const summary = (id: string, status: string) => ({
  id,
  code: `P0042-${id}`,
  templateName: 'Toxină botulinică',
  version: 1,
  status,
  createdAt: '2026-12-27T09:00:00Z',
  signedAt: null,
  completedAt: null,
  hasRecommendations: false,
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
  it('lists the forms and post sheets, each with its PDF once signed', async () => {
    serve({
      'GET /api/patients/p1/consents': () =>
        json(200, {
          data: [
            { ...summary('d1', 'completed'), hasRecommendations: true },
            summary('d2', 'draft'),
            summary('d3', 'signed'),
          ],
        }),
    });
    renderIt();
    const list = await screen.findByRole('list', { name: 'Consimțăminte' });
    const items = within(list).getAllByRole('listitem');
    expect(items[0].textContent).toContain('P0042-d1 · Completat');
    expect(
      within(items[0])
        .getByRole('link', { name: 'PDF Toxină botulinică' })
        .getAttribute('href'),
    ).toBe('/consents/d1/pdf');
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
    ).toBe('/consents/d1/pdf?part=post');
    // The form's recommendations sheet, filled in, beside it.
    expect(
      within(post[0])
        .getByRole('link', { name: 'Recomandări Toxină botulinică' })
        .getAttribute('href'),
    ).toBe('/consents/d1/pdf?part=recommendations');
    expect(post[1].textContent).toContain('De completat');
    expect(within(post[1]).queryByText('Recomandări')).toBeNull();
    expect(within(post[1]).queryByText('PDF')).toBeNull();
    expect(within(post[0]).getByText('Deschide')).toBeTruthy();
    expect(
      within(post[1]).getByRole('link', { name: /^Continuă / }).textContent,
    ).toBe('Continuă');

    // Starting a form moved to the "Procedură nouă" pop-up at the top.
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says when there is nothing yet', async () => {
    serve({
      'GET /api/patients/p1/consents': () => json(200, { data: [] }),
    });
    renderIt();
    expect(
      await screen.findByText('Niciun formular completat încă.'),
    ).toBeTruthy();
    expect(screen.getByText('Nicio fișă post procedură.')).toBeTruthy();
  });

  it('shows why it could not load', async () => {
    serve({
      'GET /api/patients/p1/consents': () => fail('internal_error', 500),
    });
    renderIt();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });
});
