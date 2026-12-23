import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { ReportPage } from './report-page';

const fetchMock = vi.fn<typeof fetch>();
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const november = {
  month: '2026-11',
  money: {
    income: { surgery: 250_000, aesthetic: 90_000, total: 340_000 },
    expenses: {
      total: 60_050,
      byCategory: [
        { name: 'Consumabile', bani: 42_050 },
        { name: '', bani: 18_000 },
      ],
    },
    balance: 279_950,
  },
  previous: {
    month: '2026-10',
    income: 100_000,
    expenses: 5_000,
    balance: -1_000,
  },
  visits: {
    done: 4,
    noShow: 1,
    cancelled: 2,
    scheduled: 3,
    byLine: { surgery: 2, aesthetic: 1, none: 1 },
    byLocation: [
      { name: 'Clinica Alfa', count: 3 },
      { name: 'Studio Beta', count: 1 },
    ],
    byProcedure: [
      { name: 'Extracție', line: 'surgery', count: 2 },
      { name: 'Toxină botulinică', line: 'aesthetic', count: 1 },
    ],
  },
  newPatients: 5,
};
const quiet = {
  ...november,
  month: '2026-12',
  money: { ...november.money, balance: -500 },
  previous: { ...november.previous, month: '2026-11' },
  visits: {
    ...november.visits,
    done: 0,
    byLine: { surgery: 0, aesthetic: 0, none: 0 },
    byLocation: [],
    byProcedure: [],
  },
};

const now = () => new Date('2026-12-23T07:00:00.000Z');
const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s/g, ' ');

function renderAt(path: string, print = vi.fn()) {
  const router = createMemoryRouter(
    [
      {
        path: '/money/report',
        element: <ReportPage now={now} print={print} />,
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('ReportPage', () => {
  it('shows money, visits, places and procedures for the month', async () => {
    fetchMock.mockResolvedValue(json(200, { data: november }));
    const print = vi.fn();
    renderAt('/money/report?month=2026-11', print);
    expect(screen.getByText('Se încarcă…')).toBeTruthy();
    const income = await screen.findByRole('region', { name: 'Încasări' });
    expect(text(income)).toBe(
      'Încasări3.400,00 RONChirurgie: 2.500,00 RONEstetică: 900,00 RONÎn octombrie: 1.000,00 RON',
    );
    expect(text(screen.getByRole('region', { name: 'Cheltuieli' }))).toBe(
      'Cheltuieli600,50 RONConsumabile: 420,50 RONtip șters: 180,00 RONÎn octombrie: 50,00 RON',
    );
    const balance = screen.getByRole('region', { name: 'Rămâne' });
    expect(text(balance)).toContain('2.799,50 RON');
    expect(text(balance)).toContain('În octombrie: -10,00 RON');
    expect(text(screen.getByRole('region', { name: 'Efectuate' }))).toBe(
      'Efectuate4Chirurgie: 2Estetică: 1Fără procedură: 1',
    );
    expect(text(screen.getByRole('region', { name: 'Pacienți noi' }))).toBe(
      'Pacienți noi5Neprezentări: 1Anulate: 2Încă programate: 3',
    );
    expect(
      within(screen.getByRole('region', { name: 'Pe locații' }))
        .getAllByRole('listitem')
        .map(text),
    ).toEqual(['Clinica Alfa3', 'Studio Beta1']);
    expect(
      within(screen.getByRole('region', { name: 'Pe proceduri' }))
        .getAllByRole('listitem')
        .map(text),
    ).toEqual(['Extracție2', 'Toxină botulinică1']);
    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/reports/monthly?month=2026-11',
    );
    expect(
      screen
        .getByRole('link', { name: 'Înapoi la încasări' })
        .getAttribute('href'),
    ).toBe('/money?month=2026-11');
    fireEvent.click(screen.getByRole('button', { name: 'Tipărește' }));
    expect(print).toHaveBeenCalled();
  });

  it('opens on this month, moves between months, and says when nothing was done', async () => {
    fetchMock.mockResolvedValue(json(200, { data: quiet }));
    const router = renderAt('/money/report');
    expect(
      await screen.findByText('Nicio programare efectuată în luna aceasta.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'decembrie 2026' }),
    ).toBeTruthy();
    expect(
      text(screen.getByRole('region', { name: 'Efectuate' })),
    ).not.toContain('Fără procedură');
    expect(
      screen
        .getByRole('region', { name: 'Rămâne' })
        .querySelector('.text-wine'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Luna anterioară' }));
    await waitFor(() =>
      expect(router.state.location.search).toBe('?month=2026-11'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Luna următoare' }));
    await waitFor(() =>
      expect(router.state.location.search).toBe('?month=2026-12'),
    );
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      '/api/reports/monthly?month=2026-12',
      '/api/reports/monthly?month=2026-11',
      '/api/reports/monthly?month=2026-12',
    ]);
  });

  it('shows an error when the report fails', async () => {
    fetchMock.mockResolvedValue(
      json(500, { error: { code: 'internal_error', message: 'x' } }),
    );
    renderAt('/money/report?month=2026-11');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });

  it('prints with the browser by default', () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));
    const printSpy = vi.fn();
    vi.stubGlobal('print', printSpy);
    const router = createMemoryRouter(
      [{ path: '/money/report', element: <ReportPage /> }],
      { initialEntries: ['/money/report?month=2026-11'] },
    );
    render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tipărește' }));
    expect(printSpy).toHaveBeenCalled();
  });
});
