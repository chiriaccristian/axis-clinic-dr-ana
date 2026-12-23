import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { MoneyPage } from './money-page';

const fetchMock = vi.fn<typeof fetch>();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
const fail = (code: string, status = 400) =>
  json(status, { error: { code, message: 'x' } });

const CONSUMABLES = '11111111-1111-4111-8111-111111111111';
const TRANSPORT = '22222222-2222-4222-8222-222222222222';
const COURSES = '33333333-3333-4333-8333-333333333333';
const categories = [
  { id: CONSUMABLES, name: 'Consumabile', active: true },
  { id: TRANSPORT, name: 'Transport', active: true },
  { id: 'old', name: 'Vechi', active: false },
];

const december = {
  month: '2026-12',
  entries: [
    {
      id: 'e2',
      kind: 'expense',
      line: null,
      categoryId: CONSUMABLES,
      amountBani: 12_000,
      note: 'Ace și seringi',
      occurredAt: '2026-12-21T10:15:00.000Z',
    },
    {
      id: 'e1',
      kind: 'income',
      line: 'surgery',
      categoryId: null,
      amountBani: 150_000,
      note: null,
      occurredAt: '2026-12-20T08:00:00.000Z',
    },
  ],
  income: { surgery: 150_000, aesthetic: 0, total: 150_000 },
  expenses: { total: 12_000, byCategory: { [CONSUMABLES]: 12_000 } },
  balance: 138_000,
};
const emptyMonth = (month: string) => ({
  month,
  entries: [],
  income: { surgery: 0, aesthetic: 0, total: 0 },
  expenses: { total: 0, byCategory: {} },
  balance: 0,
});

type Handler = (body: unknown) => Response | Promise<Response>;
function serve(routes: Record<string, Handler>) {
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`;
    const handler =
      routes[key] ??
      (key === 'GET /api/money/categories'
        ? () => json(200, { data: categories })
        : key.startsWith('GET /api/money?month=')
          ? () => json(200, { data: emptyMonth(key.slice(-7)) })
          : undefined);
    if (!handler) throw new Error(`unexpected ${key}`);
    return handler(init?.body ? JSON.parse(String(init.body)) : undefined);
  });
}
const sentBody = (method: string, path: string): unknown =>
  JSON.parse(
    String(
      fetchMock.mock.calls.find(
        ([input, init]) => String(input) === path && init?.method === method,
      )?.[1]?.body,
    ),
  );
const monthCalls = () =>
  fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.startsWith('/api/money?'));

const now = () => new Date('2026-12-22T18:56:00.000Z');

function renderAt(path = '/money') {
  const router = createMemoryRouter(
    [{ path: '/money', element: <MoneyPage now={now} /> }],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s/g, ' ');

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('MoneyPage', () => {
  it('shows the current month with totals and entries', async () => {
    serve({
      'GET /api/money?month=2026-12': () => json(200, { data: december }),
    });
    renderAt();
    expect(await screen.findByText('Cheltuială · Consumabile')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'decembrie 2026' }),
    ).toBeTruthy();
    expect(text(screen.getByRole('region', { name: 'Încasări' }))).toContain(
      'Chirurgie: 1.500,00 RON',
    );
    expect(text(screen.getByRole('region', { name: 'Cheltuieli' }))).toContain(
      'Consumabile: 120,00 RON',
    );
    expect(text(screen.getByRole('region', { name: 'Rămâne' }))).toContain(
      '1.380,00 RON',
    );
    expect(screen.getByText('Încasare · Chirurgie')).toBeTruthy();
    expect(screen.getByText('Ace și seringi')).toBeTruthy();
    // Bucharest time: 10:15 UTC is 12:15.
    expect(screen.getByText('21 dec., 12:15')).toBeTruthy();
    const amounts = within(
      screen.getByRole('list', { name: 'În luna aceasta' }),
    )
      .getAllByRole('listitem')
      .map((item) => text(item));
    expect(amounts[0]).toContain('−120,00 RON');
    expect(amounts[1]).toContain('+1.500,00 RON');
    expect(
      screen.getByRole('link', { name: 'Raport lunar' }).getAttribute('href'),
    ).toBe('/money/report?month=2026-12');
  });

  it('moves between months through the address', async () => {
    serve({});
    const router = renderAt('/money?month=2027-01');
    expect(
      await screen.findByText('Nu ai nimic trecut în luna aceasta.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Luna anterioară' }));
    await waitFor(() =>
      expect(router.state.location.search).toBe('?month=2026-12'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Luna următoare' }));
    await waitFor(() =>
      expect(router.state.location.search).toBe('?month=2027-01'),
    );
    expect(monthCalls()).toEqual([
      '/api/money?month=2027-01',
      '/api/money?month=2026-12',
      '/api/money?month=2027-01',
    ]);
  });

  it('records an income with its type and reloads', async () => {
    serve({
      'POST /api/money/income': () => json(201, { data: {} }),
    });
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: '+ Încasare' }));
    const form = screen.getByRole('form', { name: 'Încasare nouă' });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect(within(form).getByRole('alert').textContent).toBe('Alege direcția.');
    fireEvent.click(within(form).getByRole('button', { name: 'Estetică' }));
    fireEvent.change(within(form).getByLabelText('Sumă (lei)'), {
      target: { value: 'abc' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect(within(form).getByRole('alert').textContent).toContain(
      'Suma nu este validă',
    );
    fireEvent.change(within(form).getByLabelText('Sumă (lei)'), {
      target: { value: '800,50' },
    });
    fireEvent.change(
      within(form).getByLabelText('Notă (opțional, fără nume de pacienți)'),
      { target: { value: '  ' } },
    );
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    await waitFor(() => expect(monthCalls()).toHaveLength(2));
    expect(sentBody('POST', '/api/money/income')).toEqual({
      line: 'aesthetic',
      amountBani: 80_050,
      note: null,
    });
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('records an expense, adding a new kind on the way', async () => {
    serve({
      'POST /api/money/categories': (body) =>
        (body as { name: string }).name === 'Transport'
          ? fail('category_exists', 409)
          : json(201, { data: { id: COURSES, name: 'Cursuri', active: true } }),
      'POST /api/money/expenses': () => json(201, { data: {} }),
    });
    renderAt();
    fireEvent.click(
      await screen.findByRole('button', { name: '+ Cheltuială' }),
    );
    const form = screen.getByRole('form', { name: 'Cheltuială nouă' });
    // Retired kinds are not offered.
    expect(within(form).queryByRole('button', { name: 'Vechi' })).toBeNull();
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect(within(form).getByRole('alert').textContent).toBe(
      'Alege tipul de cheltuială.',
    );

    fireEvent.click(within(form).getByRole('button', { name: '+ Tip nou' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Adaugă tipul' }));
    expect(within(form).getByRole('alert').textContent).toBe(
      'Completează numele.',
    );
    const name = within(form).getByLabelText('Numele tipului nou');
    fireEvent.change(name, { target: { value: 'Transport' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Adaugă tipul' }));
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'Există deja un tip cu numele acesta.',
    );
    fireEvent.change(name, { target: { value: 'Cursuri' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Adaugă tipul' }));
    const courses = await within(form).findByRole('button', {
      name: 'Cursuri',
    });
    expect(courses.getAttribute('aria-pressed')).toBe('true');

    fireEvent.change(within(form).getByLabelText('Sumă (lei)'), {
      target: { value: '450' },
    });
    fireEvent.change(
      within(form).getByLabelText('Notă (opțional, fără nume de pacienți)'),
      { target: { value: 'Congres' } },
    );
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    await waitFor(() => expect(monthCalls()).toHaveLength(2));
    expect(sentBody('POST', '/api/money/expenses')).toEqual({
      categoryId: COURSES,
      amountBani: 45_000,
      note: 'Congres',
    });
  });

  it('cancels the new kind and the form', async () => {
    serve({});
    renderAt();
    fireEvent.click(
      await screen.findByRole('button', { name: '+ Cheltuială' }),
    );
    const form = screen.getByRole('form', { name: 'Cheltuială nouă' });
    fireEvent.click(within(form).getByRole('button', { name: '+ Tip nou' }));
    fireEvent.click(
      within(form).getAllByRole('button', { name: 'Renunță' })[0],
    );
    expect(within(form).queryByLabelText('Numele tipului nou')).toBeNull();
    fireEvent.click(within(form).getByRole('button', { name: 'Renunță' }));
    expect(screen.queryByRole('form')).toBeNull();
    expect(monthCalls()).toHaveLength(1);
  });

  it('shows a save error and keeps the form', async () => {
    serve({ 'POST /api/money/income': () => fail('invalid_amount') });
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: '+ Încasare' }));
    const form = screen.getByRole('form', { name: 'Încasare nouă' });
    fireEvent.click(within(form).getByRole('button', { name: 'Chirurgie' }));
    fireEvent.change(within(form).getByLabelText('Sumă (lei)'), {
      target: { value: '100' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect((await within(form).findByRole('alert')).textContent).toContain(
      'Suma nu este validă',
    );
    expect(
      within(form).getByRole('button', { name: 'Salvează' }),
    ).toHaveProperty('disabled', false);
  });

  it('after saving in another month, jumps to the current one', async () => {
    serve({ 'POST /api/money/income': () => json(201, { data: {} }) });
    const router = renderAt('/money?month=2026-10');
    fireEvent.click(await screen.findByRole('button', { name: '+ Încasare' }));
    const form = screen.getByRole('form', { name: 'Încasare nouă' });
    fireEvent.click(within(form).getByRole('button', { name: 'Chirurgie' }));
    fireEvent.change(within(form).getByLabelText('Sumă (lei)'), {
      target: { value: '100' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    await waitFor(() =>
      expect(router.state.location.search).toBe('?month=2026-12'),
    );
  });

  it('deletes an entry after a confirmation', async () => {
    let deleted = false;
    serve({
      'GET /api/money?month=2026-12': () =>
        json(200, {
          data: deleted
            ? { ...december, entries: december.entries.slice(1) }
            : december,
        }),
      'DELETE /api/money/e2': () => {
        deleted = true;
        return new Response(null, { status: 204 });
      },
      'DELETE /api/money/e1': () => fail('not_found', 404),
    });
    renderAt();
    const button = await screen.findByRole('button', {
      name: 'Șterge înregistrarea din 21 dec., 12:15',
    });
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('button', { name: 'Nu' }));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Șterge înregistrarea din 21 dec., 12:15',
      }),
    );
    expect(screen.getByText('Sigur ștergi?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Șterge' }));
    await waitFor(() =>
      expect(screen.queryByText('Cheltuială · Consumabile')).toBeNull(),
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Șterge înregistrarea din 20 dec., 10:00',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Șterge' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nu am găsit ce ai căutat.',
    );
  });

  it('shows a load error and unknown kinds', async () => {
    serve({
      'GET /api/money/categories': () => fail('internal_error', 500),
      'GET /api/money?month=2026-12': () => json(200, { data: december }),
      'GET /api/money?month=2026-11': () => fail('network', 0 + 503),
    });
    renderAt();
    expect(await screen.findByText('Cheltuială · tip șters')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Luna anterioară' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nu există conexiune la internet.',
    );
  });

  it('marks a negative balance', async () => {
    serve({
      'GET /api/money?month=2026-12': () =>
        json(200, {
          data: { ...emptyMonth('2026-12'), balance: -5000 },
        }),
    });
    renderAt();
    const balance = await screen.findByRole('region', { name: 'Rămâne' });
    expect(balance.querySelector('.text-wine')).toBeTruthy();
  });
});
