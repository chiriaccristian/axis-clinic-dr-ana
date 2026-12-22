import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { SettingsPage } from './settings-page';

const fetchMock = vi.fn<typeof fetch>();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const fail = (code: string, status = 400) =>
  json(status, { error: { code, message: 'x' } });

const alfa = {
  id: 'l1',
  name: 'Clinica Alfa',
  address: 'Str. Exemplu 1',
  mapsUrl: null,
  color: '#336699',
  active: true,
};
const beta = {
  ...alfa,
  id: 'l2',
  name: 'Clinica Beta',
  address: null,
  active: false,
};
const extraction = {
  id: 'p1',
  name: 'Extracție molar',
  line: 'surgery',
  durationMin: 45,
  priceBani: null,
  recallDays: 7,
  active: true,
};
const filler = {
  id: 'p2',
  name: 'Acid hialuronic',
  line: 'aesthetic',
  durationMin: 30,
  priceBani: 120050,
  recallDays: null,
  active: false,
};

/** Answers by method and path; unknown calls fail loudly. */
type Handler = (body: unknown) => Response | Promise<Response>;
function serve(routes: Record<string, Handler>) {
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`;
    const handler =
      routes[key] ??
      (key === 'GET /api/settings/digest'
        ? () => json(200, { data: { email: null } })
        : undefined);
    if (!handler) throw new Error(`unexpected ${key}`);
    return handler(init?.body ? JSON.parse(String(init.body)) : undefined);
  });
}

function sentBody(method: string, path: string): unknown {
  const call = fetchMock.mock.calls.find(
    ([input, init]) => String(input) === path && init?.method === method,
  );
  return JSON.parse(String(call?.[1]?.body));
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

function field(form: HTMLElement, label: string, value: string) {
  fireEvent.change(within(form).getByLabelText(label), { target: { value } });
}

describe('SettingsPage', () => {
  it('lists locations and procedures, inactive ones marked', async () => {
    serve({
      'GET /api/locations': () => json(200, { data: [alfa, beta] }),
      'GET /api/procedures': () => json(200, { data: [extraction, filler] }),
    });
    render(<SettingsPage />);

    expect(await screen.findByText('Clinica Alfa')).toBeTruthy();
    expect(screen.getByText('Str. Exemplu 1')).toBeTruthy();
    expect(screen.getAllByText('inactiv')).toHaveLength(2);
    expect(
      screen.getByText('Chirurgie · 45 min · control după 7 zile'),
    ).toBeTruthy();
    expect(screen.getByText(/Estetică · 30 min · 1\.200,50/)).toBeTruthy();
  });

  it('says when the lists are empty or could not load', async () => {
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => fail('internal_error', 500),
    });
    render(<SettingsPage />);
    expect(screen.getAllByText('Se încarcă…')).toHaveLength(3);
    expect(
      await screen.findByText('Nu ai adăugat încă nicio locație.'),
    ).toBeTruthy();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });

  it('shows the empty procedures note', async () => {
    serve({
      'GET /api/locations': () => Promise.reject(new TypeError('offline')),
      'GET /api/procedures': () => json(200, { data: [] }),
    });
    render(<SettingsPage />);
    expect(
      await screen.findByText('Nu ai adăugat încă nicio procedură.'),
    ).toBeTruthy();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nu există conexiune la internet.',
    );
  });

  it('adds a location and reloads the list', async () => {
    let list = [alfa];
    serve({
      'GET /api/locations': () => json(200, { data: list }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'POST /api/locations': (body) => {
        list = [alfa, { ...(body as typeof alfa), id: 'l3' }];
        return json(201, { data: list[1] });
      },
    });
    render(<SettingsPage />);
    await screen.findByText('Clinica Alfa');

    fireEvent.click(screen.getByRole('button', { name: 'Adaugă locație' }));
    const form = screen.getByRole('form', { name: 'Adaugă locație' });
    // The add button hides while a form is open.
    expect(screen.queryByRole('button', { name: 'Adaugă locație' })).toBeNull();

    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect(within(form).getByRole('alert').textContent).toBe(
      'Completează numele.',
    );

    field(form, 'Nume (de exemplu clinica parteneră)', 'Clinica Gama');
    field(form, 'Adresă (opțional)', 'Bd. Test 2');
    field(form, 'Link Google Maps (opțional)', 'https://maps.example.com/x');
    field(form, 'Culoare în agendă', '#112233');
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));

    expect(await screen.findByText('Clinica Gama')).toBeTruthy();
    expect(
      screen.queryByRole('form', { name: /^(Adaugă|Editează)/ }),
    ).toBeNull();
    expect(sentBody('POST', '/api/locations')).toEqual({
      name: 'Clinica Gama',
      address: 'Bd. Test 2',
      mapsUrl: 'https://maps.example.com/x',
      color: '#112233',
      active: true,
    });
  });

  it('edits a location, shows a server error, and can cancel', async () => {
    let answer = fail('internal_error', 500);
    serve({
      'GET /api/locations': () => json(200, { data: [alfa] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'PUT /api/locations/l1': () => answer,
    });
    render(<SettingsPage />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Editează Clinica Alfa' }),
    );
    const form = screen.getByRole('form', { name: 'Editează locația' });
    expect(
      (within(form).getByLabelText('Adresă (opțional)') as HTMLInputElement)
        .value,
    ).toBe('Str. Exemplu 1');
    fireEvent.click(
      within(form).getByLabelText('Activ (apare la programări noi)'),
    );
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));

    expect((await within(form).findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
    expect(sentBody('PUT', '/api/locations/l1')).toMatchObject({
      active: false,
    });

    answer = json(200, { data: { ...alfa, active: false } });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('form', { name: /^(Adaugă|Editează)/ }),
      ).toBeNull(),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Editează Clinica Alfa' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Renunță' }));
    expect(
      screen.queryByRole('form', { name: /^(Adaugă|Editează)/ }),
    ).toBeNull();
  });

  it('adds a procedure with a price in lei', async () => {
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'POST /api/procedures': (body) =>
        json(201, { data: { ...(body as typeof filler), id: 'p9' } }),
    });
    render(<SettingsPage />);
    await screen.findByText('Nu ai adăugat încă nicio procedură.');
    fireEvent.click(screen.getByRole('button', { name: 'Adaugă procedură' }));
    const form = screen.getByRole('form', { name: 'Adaugă procedură' });
    const save = () =>
      fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));

    field(form, 'Nume procedură', 'Toxină botulinică');
    field(form, 'Preț uzual în lei (opțional)', '12,345');
    save();
    expect(within(form).getByRole('alert').textContent).toContain(
      'Prețul nu este valid',
    );

    field(form, 'Preț uzual în lei (opțional)', '900');
    field(form, 'Control după (zile, opțional)', 'două');
    save();
    expect(within(form).getByRole('alert').textContent).toContain(
      'Controlul trebuie',
    );

    field(form, 'Control după (zile, opțional)', '14');
    field(form, 'Durată (minute)', '2');
    save();
    expect(within(form).getByRole('alert').textContent).toContain(
      'Durata trebuie',
    );

    field(form, 'Durată (minute)', '40');
    field(form, 'Direcție', 'aesthetic');
    save();
    await waitFor(() =>
      expect(
        screen.queryByRole('form', { name: /^(Adaugă|Editează)/ }),
      ).toBeNull(),
    );
    expect(sentBody('POST', '/api/procedures')).toEqual({
      name: 'Toxină botulinică',
      line: 'aesthetic',
      durationMin: 40,
      priceBani: 90000,
      recallDays: 14,
      active: true,
    });
  });

  it('edits a procedure and shows a refused save', async () => {
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [filler] }),
      'PUT /api/procedures/p2': () => fail('invalid_line'),
    });
    render(<SettingsPage />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Editează Acid hialuronic' }),
    );
    const form = screen.getByRole('form', { name: 'Editează procedura' });
    expect(
      (
        within(form).getByLabelText(
          'Preț uzual în lei (opțional)',
        ) as HTMLInputElement
      ).value,
    ).toBe('1200,50');
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'Alege direcția.',
    );
    expect(sentBody('PUT', '/api/procedures/p2')).toMatchObject({
      priceBani: 120050,
      recallDays: null,
      active: false,
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Renunță' }));
    expect(
      screen.queryByRole('form', { name: /^(Adaugă|Editează)/ }),
    ).toBeNull();
  });

  it('sets, changes and turns off the evening e-mail', async () => {
    let stored: string | null = null;
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/settings/digest': () => json(200, { data: { email: stored } }),
      'PUT /api/settings/digest': (body) => {
        stored = (body as { email: string | null }).email;
        return stored === 'refuz@example.com'
          ? fail('invalid_email')
          : json(200, { data: { email: stored } });
      },
    });
    render(<SettingsPage />);
    const form = screen.getByRole('form', { name: 'Emailul de seară' });
    expect(within(form).getByText('Se încarcă…')).toBeTruthy();
    const input = (await within(form).findByLabelText(
      'Adresa de e-mail',
    )) as HTMLInputElement;
    expect(within(form).getByText(/Emailul este oprit/)).toBeTruthy();
    const save = () =>
      fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));

    fireEvent.change(input, { target: { value: 'nu-e-adresa' } });
    save();
    expect(within(form).getByRole('alert').textContent).toBe(
      'Adresa de e-mail nu este validă.',
    );
    fireEvent.change(input, { target: { value: ' doctor@example.com ' } });
    save();
    expect(
      await within(form).findByText('Se trimite la doctor@example.com.'),
    ).toBeTruthy();
    expect(within(form).queryByRole('alert')).toBeNull();

    fireEvent.change(input, { target: { value: 'refuz@example.com' } });
    save();
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'Adresa de e-mail nu este validă.',
    );

    fireEvent.change(input, { target: { value: '' } });
    save();
    expect(await within(form).findByText(/Emailul este oprit/)).toBeTruthy();
    expect(stored).toBeNull();
  });

  it('shows why the e-mail setting could not load', async () => {
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/settings/digest': () => fail('internal_error', 500),
    });
    render(<SettingsPage />);
    const form = screen.getByRole('form', { name: 'Emailul de seară' });
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });
});
