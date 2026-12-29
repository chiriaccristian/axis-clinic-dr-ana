import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { SignatureImageFailure } from '@org/cabinet-app-ui-signature';
import { EMPTY_PRACTICE_PROFILE } from '@org/cabinet-models';
import { MemoryRouter } from 'react-router-dom';
import { SettingsPage } from './settings-page';

const { fromImage } = vi.hoisted(() => ({
  fromImage: vi.fn<(file: Blob, maxChars: number) => Promise<string>>(),
}));
vi.mock('@org/cabinet-app-ui-signature', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  signatureFromImage: fromImage,
}));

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
        ? () =>
            json(200, {
              data: {
                email: null,
                enabled: true,
                lastSentAt: null,
                lastDay: null,
              },
            })
        : key === 'GET /api/settings/practice'
          ? () => json(200, { data: EMPTY_PRACTICE_PROFILE })
          : key === 'GET /api/settings/signature'
            ? () => json(200, { data: { image: null, updatedAt: null } })
            : key === 'GET /api/consent-templates'
              ? () => json(200, { data: [] })
              : /^GET \/api\/consent-templates\/\w+\/recommendations$/.test(key)
                ? () => json(200, { data: { layout: true, image: null } })
                : key === 'GET /api/auth/config'
                  ? () =>
                      json(200, {
                        data: { googleClientId: 'id', passkeys: false },
                      })
                  : key === 'GET /api/auth/passkeys'
                    ? () => json(200, { data: [] })
                    : undefined);
    if (!handler) throw new Error(`unexpected ${key}`);
    return handler(
      typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    );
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
  // jsdom cannot draw: the signature pad gets no context.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The page in a router, opened on one tab (the first one by default). */
function renderPage(tab?: string) {
  return render(
    <MemoryRouter initialEntries={[tab ? `/settings?tab=${tab}` : '/settings']}>
      <SettingsPage />
    </MemoryRouter>,
  );
}

function field(form: HTMLElement, label: string, value: string) {
  fireEvent.change(within(form).getByLabelText(label), { target: { value } });
}

describe('SettingsPage', () => {
  it('lists locations and procedures, inactive ones marked', async () => {
    serve({
      'GET /api/locations': () => json(200, { data: [alfa, beta] }),
      'GET /api/procedures': () => json(200, { data: [extraction, filler] }),
    });
    renderPage();

    expect(await screen.findByText('Clinica Alfa')).toBeTruthy();
    expect(screen.getByText('Str. Exemplu 1')).toBeTruthy();
    expect(screen.getAllByText('inactiv')).toHaveLength(2);
    expect(screen.getByText('45 min · control după 7 zile')).toBeTruthy();
    expect(screen.getByText(/^30 min · 1\.200,50/)).toBeTruthy();
  });

  it('says when the lists are empty or could not load', async () => {
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => fail('internal_error', 500),
    });
    renderPage();
    // Locations, procedures and my passkey devices.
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
    renderPage();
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
    renderPage();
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
    renderPage();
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
    renderPage();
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
    renderPage();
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
    vi.useFakeTimers({ toFake: ['Date'] });
    // Saturday 26 Dec 2026, 21:00 in Bucharest.
    vi.setSystemTime(new Date('2026-12-26T19:00:00Z'));
    let stored: string | null = null;
    const settings = () => ({
      email: stored,
      enabled: true,
      lastSentAt: null,
      lastDay: null,
    });
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/settings/digest': () => json(200, { data: settings() }),
      'PUT /api/settings/digest': (body) => {
        const email = (body as { email: string | null }).email;
        if (email === 'refuz@example.com') return fail('invalid_email');
        stored = email;
        return json(200, { data: settings() });
      },
    });
    renderPage('emails');
    const form = screen.getByRole('form', { name: 'Emailul de seară' });
    expect(within(form).getByText('Se încarcă…')).toBeTruthy();
    const input = (await within(form).findByLabelText(
      'Adresa de e-mail',
    )) as HTMLInputElement;
    expect(within(form).getByText('Oprit')).toBeTruthy();
    expect(within(form).getByText(/Emailul este oprit/)).toBeTruthy();
    expect(within(form).queryByRole('button', { name: 'Renunță' })).toBeNull();
    const save = () =>
      fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));

    fireEvent.change(input, { target: { value: 'nu-e-adresa' } });
    save();
    expect(within(form).getByRole('alert').textContent).toBe(
      'Adresa de e-mail nu este validă.',
    );
    fireEvent.change(input, { target: { value: ' doctor@example.com ' } });
    save();
    expect(await within(form).findByText('doctor@example.com')).toBeTruthy();
    expect(within(form).getByText('Activ · zilnic la 22:00')).toBeTruthy();
    expect(
      within(form).getByText('Încă nu s-a trimis niciun e-mail.'),
    ).toBeTruthy();
    expect(within(form).getByText(/Următoarea: azi la 22:00/)).toBeTruthy();
    expect(within(form).queryByLabelText('Adresa de e-mail')).toBeNull();

    // Change, then think better of it.
    fireEvent.click(within(form).getByRole('button', { name: 'Schimbă' }));
    expect(within(form).getByText(/Lasă câmpul gol/)).toBeTruthy();
    fireEvent.click(within(form).getByRole('button', { name: 'Renunță' }));
    expect(within(form).queryByLabelText('Adresa de e-mail')).toBeNull();

    fireEvent.click(within(form).getByRole('button', { name: 'Schimbă' }));
    const edit = within(form).getByLabelText(
      'Adresa de e-mail',
    ) as HTMLInputElement;
    expect(edit.value).toBe('doctor@example.com');
    fireEvent.change(edit, { target: { value: 'refuz@example.com' } });
    save();
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'Adresa de e-mail nu este validă.',
    );

    fireEvent.change(edit, { target: { value: '' } });
    save();
    expect(await within(form).findByText('Oprit')).toBeTruthy();
    expect(stored).toBeNull();
    vi.useRealTimers();
  });

  it('shows the last e-mail sent and the next one', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // Saturday 26 Dec 2026, 10:00 in Bucharest; tonight's already went.
    vi.setSystemTime(new Date('2026-12-26T08:00:00Z'));
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/settings/digest': () =>
        json(200, {
          data: {
            email: 'doctor@example.com',
            enabled: true,
            lastSentAt: '2026-12-26T07:30:00Z',
            lastDay: '2026-12-27',
          },
        }),
    });
    renderPage('emails');
    const form = screen.getByRole('form', { name: 'Emailul de seară' });
    expect(
      await within(form).findByText('Sâmbătă, 26 decembrie, 09:30 · trimis ✓'),
    ).toBeTruthy();
    expect(within(form).getByText(/Următoarea: mâine la 22:00/)).toBeTruthy();
    vi.useRealTimers();
  });

  it('pauses and resumes the evening e-mail with a switch', async () => {
    let enabled = true;
    let refuse = false;
    const settings = () => ({
      email: 'doctor@example.com',
      enabled,
      lastSentAt: '2026-12-26T20:00:00Z',
      lastDay: '2026-12-27',
    });
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/settings/digest': () => json(200, { data: settings() }),
      'PUT /api/settings/digest': (body) => {
        if (refuse) return fail('internal_error', 500);
        enabled = (body as { enabled: boolean }).enabled;
        return json(200, { data: settings() });
      },
    });
    renderPage('emails');
    const form = screen.getByRole('form', { name: 'Emailul de seară' });
    const toggle = await within(form).findByRole('switch', {
      name: 'Trimite emailul în fiecare seară',
    });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(within(form).getByText(/Următoarea:/)).toBeTruthy();

    fireEvent.click(toggle);
    expect(await within(form).findByText('Oprit')).toBeTruthy();
    expect(enabled).toBe(false);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(within(form).getByText(/Adresa rămâne salvată/)).toBeTruthy();
    expect(within(form).getByText('doctor@example.com')).toBeTruthy();
    expect(within(form).queryByText(/Următoarea:/)).toBeNull();

    refuse = true;
    fireEvent.click(toggle);
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
    refuse = false;
    fireEvent.click(toggle);
    expect(
      await within(form).findByText('Activ · zilnic la 22:00'),
    ).toBeTruthy();
    expect(enabled).toBe(true);
    expect(within(form).queryByRole('alert')).toBeNull();
  });

  it('shows why the e-mail setting could not load', async () => {
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/settings/digest': () => fail('internal_error', 500),
    });
    renderPage('emails');
    const form = screen.getByRole('form', { name: 'Emailul de seară' });
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });

  it('saves the company and doctor shown on forms', async () => {
    let stored = { ...EMPTY_PRACTICE_PROFILE, legalName: 'Cabinet Exemplu' };
    let refuse = true;
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/settings/practice': () => json(200, { data: stored }),
      'PUT /api/settings/practice': (body) => {
        if (refuse) return fail('internal_error', 500);
        stored = body as typeof stored;
        return json(200, { data: stored });
      },
    });
    renderPage('company');
    const form = screen.getByRole('form', { name: 'Firma și medicul' });
    expect(within(form).getByText('Se încarcă…')).toBeTruthy();
    const name = (await within(form).findByLabelText(
      'Denumirea firmei',
    )) as HTMLInputElement;
    expect(name.value).toBe('Cabinet Exemplu');
    const save = () =>
      fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));

    field(form, 'CUI / CIF', 'x'.repeat(21));
    save();
    expect(within(form).getByRole('alert').textContent).toBe(
      'CUI-ul este prea lung.',
    );
    field(form, 'CUI / CIF', ' 12345678 ');
    field(form, 'Numele medicului (cum apare la semnătură)', 'Dr. Exemplu');
    save();
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
    refuse = false;
    save();
    expect((await within(form).findByRole('status')).textContent).toBe(
      'Salvat.',
    );
    expect(sentBody('PUT', '/api/settings/practice')).toMatchObject({
      legalName: 'Cabinet Exemplu',
      taxId: '12345678',
      doctorName: 'Dr. Exemplu',
      phone: null,
    });
    field(form, 'Telefon', '0700 000 000');
    expect(within(form).queryByRole('status')).toBeNull();
  });

  it('shows why the practice data could not load', async () => {
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/settings/practice': () => fail('internal_error', 500),
    });
    renderPage('company');
    const form = screen.getByRole('form', { name: 'Firma și medicul' });
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });

  describe('my signature', () => {
    const png = 'data:image/png;base64,iVBORw0KGgo';
    beforeEach(() => {
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
      vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(png);
    });
    afterEach(() => vi.restoreAllMocks());

    /** A stroke on the pad; jsdom cannot draw, so the PNG is faked. */
    function sign(pad: HTMLElement) {
      // getContext is null in jsdom: let the pad start a stroke anyway.
      vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
        scale: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        clearRect: vi.fn(),
      } as unknown as CanvasRenderingContext2D);
      fireEvent.pointerDown(pad);
      fireEvent.pointerUp(pad);
    }

    it('draws, saves, redraws and removes it', async () => {
      let stored: string | null = null;
      let refuse = true;
      serve({
        'GET /api/locations': () => json(200, { data: [] }),
        'GET /api/procedures': () => json(200, { data: [] }),
        'GET /api/settings/signature': () =>
          json(200, { data: { image: stored, updatedAt: null } }),
        'PUT /api/settings/signature': (body) => {
          if (refuse) return fail('invalid_signature');
          stored = (body as { image: string }).image;
          return json(200, {
            data: { image: stored, updatedAt: '2026-12-27T10:00:00Z' },
          });
        },
        'DELETE /api/settings/signature': () =>
          new Response(null, { status: 204 }),
      });
      renderPage('forms');
      const pad = await screen.findByRole('img', {
        name: 'Chenar pentru semnătură',
      });
      const save = () =>
        screen
          .getAllByRole('button', { name: 'Salvează' })
          .find((b) =>
            b.closest('section')?.textContent?.includes('Semnătura mea'),
          );
      expect((save() as HTMLButtonElement).disabled).toBe(true);
      expect(screen.queryByRole('button', { name: 'Renunță' })).toBeNull();

      sign(pad);
      fireEvent.click(save() as HTMLElement);
      expect((await screen.findByRole('alert')).textContent).toBe(
        'Semnătura nu a putut fi salvată. Reia desenul.',
      );
      refuse = false;
      fireEvent.click(save() as HTMLElement);
      const saved = (await screen.findByRole('img', {
        name: 'Semnătura salvată',
      })) as HTMLImageElement;
      expect(saved.src).toBe(png);
      expect(
        screen.getByText(/Salvată duminică, 27 decembrie 2026/),
      ).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Semnează din nou' }));
      fireEvent.click(screen.getByRole('button', { name: 'Renunță' }));
      expect(
        screen.getByRole('img', { name: 'Semnătura salvată' }),
      ).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Șterge semnătura' }));
      expect(
        await screen.findByRole('img', { name: 'Chenar pentru semnătură' }),
      ).toBeTruthy();
      expect(sentBody('PUT', '/api/settings/signature')).toEqual({
        image: png,
      });
    });

    it('makes it from an uploaded picture, after a preview', async () => {
      const uploaded = 'data:image/png;base64,iVBORw0KGgoUP';
      let stored: string | null = png;
      serve({
        'GET /api/locations': () => json(200, { data: [] }),
        'GET /api/procedures': () => json(200, { data: [] }),
        'GET /api/settings/signature': () =>
          json(200, {
            data: { image: stored, updatedAt: '2026-12-27T10:00:00Z' },
          }),
        'PUT /api/settings/signature': (body) => {
          stored = (body as { image: string }).image;
          return json(200, {
            data: { image: stored, updatedAt: '2026-12-29T10:00:00Z' },
          });
        },
      });
      renderPage('forms');
      await screen.findByRole('img', { name: 'Semnătura salvată' });
      const input = screen.getByLabelText('Imagine cu semnătura');
      const photo = new File(['x'], 'semnatura.jpg', { type: 'image/jpeg' });
      const choose = () =>
        fireEvent.change(input, { target: { files: [photo] } });

      fromImage.mockRejectedValueOnce(
        new SignatureImageFailure('signature_image_empty'),
      );
      choose();
      expect((await screen.findByRole('alert')).textContent).toBe(
        'Nu am găsit semnătura în imagine. Fotografiază-o de aproape, pe hârtie albă, cu lumină bună.',
      );
      fromImage.mockRejectedValueOnce(new Error('boom'));
      choose();
      expect((await screen.findByRole('alert')).textContent).toBe(
        'Imaginea nu a putut fi citită. Încearcă o poză JPG sau PNG.',
      );
      // No file picked: nothing happens.
      fireEvent.change(input, { target: { files: [] } });

      let finish: (value: string) => void = () => undefined;
      fromImage.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      choose();
      expect(
        screen.getByRole('button', { name: 'Se pregătește imaginea…' }),
      ).toBeTruthy();
      finish(uploaded);
      const preview = (await screen.findByRole('img', {
        name: 'Semnătura din imagine',
      })) as HTMLImageElement;
      expect(preview.src).toBe(uploaded);
      expect(fromImage).toHaveBeenLastCalledWith(photo, 80_000);

      fireEvent.click(screen.getByRole('button', { name: 'Renunță' }));
      expect(
        screen.getByRole('img', { name: 'Semnătura salvată' }),
      ).toBeTruthy();

      fromImage.mockResolvedValueOnce(uploaded);
      fireEvent.click(screen.getByRole('button', { name: 'Semnează din nou' }));
      // The upload button sits beside the pad too.
      const pick = vi.spyOn(input as HTMLInputElement, 'click');
      fireEvent.click(screen.getByRole('button', { name: 'Încarcă poză' }));
      expect(pick).toHaveBeenCalled();
      choose();
      await screen.findByRole('img', { name: 'Semnătura din imagine' });
      const save = screen
        .getAllByRole('button', { name: 'Salvează' })
        .find((b) =>
          b.closest('section')?.textContent?.includes('Semnătura mea'),
        ) as HTMLElement;
      fireEvent.click(save);
      const saved = (await screen.findByRole('img', {
        name: 'Semnătura salvată',
      })) as HTMLImageElement;
      expect(saved.src).toBe(uploaded);
      expect(sentBody('PUT', '/api/settings/signature')).toEqual({
        image: uploaded,
      });
    });

    it('shows why it could not load', async () => {
      serve({
        'GET /api/locations': () => json(200, { data: [] }),
        'GET /api/procedures': () => json(200, { data: [] }),
        'GET /api/settings/signature': () => fail('internal_error', 500),
      });
      renderPage('forms');
      const section = (
        await screen.findByRole('heading', { name: 'Semnătura mea' })
      ).closest('section') as HTMLElement;
      expect((await within(section).findByRole('alert')).textContent).toBe(
        'A apărut o eroare. Încearcă din nou.',
      );
    });
  });

  it('imports a form file, shows its version and hides it', async () => {
    let forms = [
      {
        id: 't1',
        key: 'toxina',
        name: 'Toxină botulinică',
        active: true,
        version: 1,
        versionId: 'v1',
        sha256: 'a'.repeat(64),
        publishedAt: '2026-12-27T10:00:00Z',
      },
    ];
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/consent-templates': () => json(200, { data: forms }),
      'POST /api/consent-templates': (body) => {
        if ((body as { key?: string }).key !== 'buze')
          return fail('invalid_template_body');
        const added = { ...forms[0], id: 't2', key: 'buze', name: 'Buze' };
        forms = [added, ...forms];
        return json(200, { data: added });
      },
      'PUT /api/consent-templates/t1/active': () => {
        forms = forms.map((f) => (f.id === 't1' ? { ...f, active: false } : f));
        return json(200, { data: forms[1] });
      },
    });
    renderPage('forms');
    expect(await screen.findByText('versiunea 1 · 27 dec.')).toBeTruthy();
    const file = screen.getByLabelText(
      'Fișierul formularului (JSON)',
    ) as HTMLInputElement;
    const click = vi.spyOn(file, 'click').mockImplementation(() => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Importă formular' }));
    expect(click).toHaveBeenCalled();

    const pick = (text: string) =>
      fireEvent.change(file, {
        target: { files: [new File([text], 'f.json')] },
      });
    pick('nu e json');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Fișierul nu este un formular (JSON).',
    );
    pick('{"key":"alt"}');
    expect(
      await screen.findByText(
        'Conținutul formularului nu este valid. Verifică fișierul.',
      ),
    ).toBeTruthy();
    pick('{"key":"buze"}');
    expect((await screen.findByRole('status')).textContent).toBe(
      'Importat: Buze, versiunea 1.',
    );
    expect(await screen.findByText('Buze')).toBeTruthy();
    fireEvent.change(file, { target: { files: [] } });

    fireEvent.click(
      screen.getByRole('button', { name: 'Ascunde Toxină botulinică' }),
    );
    expect(
      await screen.findByRole('button', { name: 'Arată Toxină botulinică' }),
    ).toBeTruthy();
  });

  it("uploads, replaces and removes a form's recommendations picture", async () => {
    const form = {
      id: 't1',
      key: 'toxina',
      name: 'Toxină botulinică',
      active: true,
      version: 2,
      versionId: 'v2',
      sha256: 'a'.repeat(64),
      publishedAt: '2026-12-28T10:00:00Z',
    };
    const plain = { ...form, id: 't2', name: 'Buze', versionId: 'v3' };
    let image: object | null = null;
    const line = (text: string) =>
      screen.findByText(
        (_, el) => el?.tagName === 'P' && el.textContent === text,
      );
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/consent-templates': () => json(200, { data: [form, plain] }),
      'GET /api/consent-templates/t1/recommendations': () =>
        json(200, { data: { layout: true, image } }),
      'GET /api/consent-templates/t2/recommendations': () =>
        fail('internal_error', 500),
      'PUT /api/consent-templates/t1/recommendations/image': () => {
        if (image) return fail('invalid_image');
        image = {
          contentType: 'image/png',
          sizeBytes: 3,
          updatedAt: '2026-12-28T11:00:00Z',
        };
        return json(200, { data: image });
      },
      'DELETE /api/consent-templates/t1/recommendations/image': () => {
        image = null;
        return new Response(null, { status: 204 });
      },
    });
    renderPage('forms');
    expect(await line('Fișa de recomandări: lipsește poza')).toBeTruthy();
    // A form whose sheet could not be read says so on its own row.
    expect((await screen.findAllByRole('alert'))[0].textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
    const file = screen.getByLabelText(
      'Poza fișei de recomandări pentru Toxină botulinică (JPEG sau PNG)',
    ) as HTMLInputElement;
    const click = vi.spyOn(file, 'click').mockImplementation(() => undefined);
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Încarcă poza fișei pentru Toxină botulinică',
      }),
    );
    expect(click).toHaveBeenCalled();
    const pick = (picked: File[]) =>
      fireEvent.change(file, { target: { files: picked } });

    pick([new File(['x'], 'f.webp', { type: 'image/webp' })]);
    expect(
      await screen.findByText('Poza trebuie să fie JPEG sau PNG.'),
    ).toBeTruthy();
    const big = new File(['x'], 'f.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
    pick([big]);
    expect(
      await screen.findByText('Poza trebuie să aibă cel mult 5 MB.'),
    ).toBeTruthy();
    pick([]);
    pick([new File(['png'], 'f.png', { type: 'image/png' })]);
    expect(
      await line('Fișa de recomandări: poză încărcată 28 dec.'),
    ).toBeTruthy();
    expect(
      screen
        .getByRole('img', {
          name: 'Fișa de recomandări pentru Toxină botulinică',
        })
        .getAttribute('src'),
    ).toBe(
      '/api/consent-templates/t1/recommendations/image?v=2026-12-28T11%3A00%3A00Z',
    );
    const upload = fetchMock.mock.calls.find(
      ([, init]) => init?.method === 'PUT',
    );
    expect(upload?.[1]?.headers).toMatchObject({ 'Content-Type': 'image/png' });

    // The server's refusal is shown under the row.
    pick([new File(['png'], 'f.png', { type: 'image/png' })]);
    expect(
      await screen.findByText('Fișierul nu este o poză care se poate citi.'),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Șterge poza fișei pentru Toxină botulinică',
      }),
    );
    expect(await line('Fișa de recomandări: lipsește poza')).toBeTruthy();
    expect(
      screen.queryByRole('img', {
        name: 'Fișa de recomandări pentru Toxină botulinică',
      }),
    ).toBeNull();
  });

  it('says when a form does not place details on a sheet yet', async () => {
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
      'GET /api/consent-templates': () =>
        json(200, {
          data: [
            {
              id: 't1',
              key: 'toxina',
              name: 'Toxină botulinică',
              active: true,
              version: 1,
              versionId: 'v1',
              sha256: 'a'.repeat(64),
              publishedAt: '2026-12-27T10:00:00Z',
            },
          ],
        }),
      'GET /api/consent-templates/t1/recommendations': () =>
        json(200, { data: { layout: false, image: null } }),
    });
    renderPage('forms');
    expect(
      await screen.findByText(
        'Formularul nu spune încă unde se scriu detaliile. Importă versiunea cu fișă.',
      ),
    ).toBeTruthy();
  });

  it('says when there are no forms', async () => {
    serve({
      'GET /api/locations': () => json(200, { data: [] }),
      'GET /api/procedures': () => json(200, { data: [] }),
    });
    renderPage('forms');
    expect(
      await screen.findByText('Nu ai importat încă niciun formular.'),
    ).toBeTruthy();
  });

  describe('tabs', () => {
    const tab = (name: string) =>
      screen.getByRole('tab', { name: new RegExp(`^${name}`) });

    it('opens one tab at a time, by tap or arrow keys', async () => {
      serve({
        'GET /api/locations': () => json(200, { data: [] }),
        'GET /api/procedures': () => json(200, { data: [] }),
      });
      renderPage();
      expect(tab('Cabinet').getAttribute('aria-selected')).toBe('true');
      expect(
        await screen.findByText('Nu ai adăugat încă nicio locație.'),
      ).toBeTruthy();
      expect(screen.queryByText('Formulare de consimțământ')).toBeNull();

      fireEvent.click(tab('Acte'));
      expect(tab('Acte').getAttribute('aria-selected')).toBe('true');
      expect(tab('Cabinet').tabIndex).toBe(-1);
      expect(screen.getByRole('tabpanel', { name: /^Acte/ })).toBeTruthy();
      expect(
        await screen.findByText('Nu ai importat încă niciun formular.'),
      ).toBeTruthy();
      expect(screen.queryByText('Locații')).toBeNull();

      const list = screen.getByRole('tablist', { name: 'Secțiuni din setări' });
      fireEvent.keyDown(list, { key: 'ArrowRight' });
      expect(document.activeElement).toBe(tab('E-mail'));
      expect(
        screen.getByRole('form', { name: 'Emailul de seară' }),
      ).toBeTruthy();
      fireEvent.keyDown(list, { key: 'ArrowDown' });
      expect(tab('Profil').getAttribute('aria-selected')).toBe('true');
      fireEvent.keyDown(list, { key: 'ArrowRight' });
      expect(tab('Cabinet').getAttribute('aria-selected')).toBe('true');
      fireEvent.keyDown(list, { key: 'ArrowLeft' });
      expect(tab('Profil').getAttribute('aria-selected')).toBe('true');
      fireEvent.keyDown(list, { key: 'ArrowUp' });
      expect(tab('E-mail').getAttribute('aria-selected')).toBe('true');
      fireEvent.keyDown(list, { key: 'Enter' });
      expect(tab('E-mail').getAttribute('aria-selected')).toBe('true');
    });

    it('falls back to the first tab for an unknown one', async () => {
      serve({
        'GET /api/locations': () => json(200, { data: [] }),
        'GET /api/procedures': () => json(200, { data: [] }),
      });
      renderPage('nope');
      expect(tab('Cabinet').getAttribute('aria-selected')).toBe('true');
      expect(
        await screen.findByText('Nu ai adăugat încă nicio locație.'),
      ).toBeTruthy();
    });

    it('groups procedures by direction, leaving out an empty one', async () => {
      serve({
        'GET /api/locations': () => json(200, { data: [] }),
        'GET /api/procedures': () => json(200, { data: [filler] }),
      });
      renderPage();
      expect(
        await screen.findByRole('heading', { name: 'Estetică' }),
      ).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Chirurgie' })).toBeNull();
    });

    it('saves the e-mail fields and keeps the company ones', async () => {
      const stored = {
        ...EMPTY_PRACTICE_PROFILE,
        legalName: 'Cabinet Exemplu',
        brandName: 'Clinica Exemplu',
      };
      serve({
        'GET /api/settings/practice': () => json(200, { data: stored }),
        'PUT /api/settings/practice': (body) => json(200, { data: body }),
      });
      renderPage('emails');
      const form = screen.getByRole('form', { name: 'E-mailul către pacient' });
      const brand = (await within(form).findByLabelText(
        'Numele cabinetului (în e-mailuri)',
      )) as HTMLInputElement;
      expect(brand.value).toBe('Clinica Exemplu');
      expect(within(form).queryByLabelText('Denumirea firmei')).toBeNull();
      field(form, 'E-mail de contact', 'contact@exemplu.ro');
      fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
      expect((await within(form).findByRole('status')).textContent).toBe(
        'Salvat.',
      );
      expect(sentBody('PUT', '/api/settings/practice')).toMatchObject({
        legalName: 'Cabinet Exemplu',
        brandName: 'Clinica Exemplu',
        contactEmail: 'contact@exemplu.ro',
      });
    });
  });
});
