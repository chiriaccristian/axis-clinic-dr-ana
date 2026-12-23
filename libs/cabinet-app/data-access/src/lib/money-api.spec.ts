import { jsonResponse } from '../test-utils';
import { moneyApi } from './money-api';

describe('moneyApi', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => jsonResponse(200, { data: [] }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const call = (index: number) =>
    fetchMock.mock.calls[index] as [string, RequestInit];

  it('reads a month and saves entries', async () => {
    await moneyApi.month('2026-12');
    await moneyApi.addIncome({ line: 'surgery', amountBani: 100, note: null });
    await moneyApi.addExpense({
      categoryId: 'c1',
      amountBani: 50,
      note: 'Ace',
    });
    expect(call(0)[0]).toBe('/api/money?month=2026-12');
    expect(call(1)).toEqual([
      '/api/money/income',
      expect.objectContaining({
        method: 'POST',
        body: '{"line":"surgery","amountBani":100,"note":null}',
      }),
    ]);
    expect(call(2)[0]).toBe('/api/money/expenses');
  });

  it('removes an entry', async () => {
    fetchMock.mockImplementation(
      async () => new Response(null, { status: 204 }),
    );
    await expect(moneyApi.remove('e1')).resolves.toBeUndefined();
    expect(call(0)).toEqual([
      '/api/money/e1',
      expect.objectContaining({ method: 'DELETE' }),
    ]);
  });

  it('reads and adds kinds of expenses', async () => {
    await moneyApi.categories();
    await moneyApi.createCategory({ name: 'Cursuri', active: true });
    expect(call(0)[0]).toBe('/api/money/categories');
    expect(call(1)[1]).toMatchObject({
      method: 'POST',
      body: '{"name":"Cursuri","active":true}',
    });
  });

  it('reads the monthly report', async () => {
    await moneyApi.report('2026-11');
    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/reports/monthly?month=2026-11',
    );
  });
});
