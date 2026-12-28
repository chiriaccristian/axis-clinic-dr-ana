import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { PatientDetailPage } from './patient-detail-page';
import { EditPatientPage, NewPatientPage } from './patient-form-page';
import { PatientsPage } from './patients-page';
import { ageOn } from './shared';

const fetchMock = vi.fn<typeof fetch>();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
const fail = (code: string, status = 400) =>
  json(status, { error: { code, message: 'x' } });

const ioana = {
  id: 'p1',
  number: 42,
  lastName: 'Popescu',
  firstName: 'Ioana',
  phone: '0712 345 678',
  email: 'ioana@example.com',
  birthDate: '1990-12-23',
  address: 'Str. Exemplu nr. 1, Galați',
  medicalNotes: 'Alergii: penicilină\nTratament zilnic',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};
const andrei = {
  id: 'p2',
  lastName: 'Popa',
  firstName: 'Andrei',
  phone: null,
  birthDate: null,
};

type Handler = (body: unknown) => Response | Promise<Response>;
function serve(routes: Record<string, Handler>) {
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`;
    const handler =
      routes[key] ??
      (/^GET \/api\/patients\/[^/]+\/image-consent$/.test(key)
        ? () => json(200, { data: null })
        : undefined) ??
      (/^GET \/api\/patients\/[^/]+\/(photos|appointments|consents)$/.test(
        key,
      ) || key === 'GET /api/consent-templates'
        ? () => json(200, { data: [] })
        : undefined);
    if (!handler) throw new Error(`unexpected ${key}`);
    return handler(init?.body ? JSON.parse(String(init.body)) : undefined);
  });
}

const sent = (method: string, path: string): unknown => {
  const call = fetchMock.mock.calls.find(
    ([input, init]) => String(input) === path && init?.method === method,
  );
  return JSON.parse(String(call?.[1]?.body));
};

const today = new Date(2026, 11, 22);

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/patients', element: <PatientsPage delayMs={0} /> },
      { path: '/patients/new', element: <NewPatientPage /> },
      { path: '/patients/:id', element: <PatientDetailPage today={today} /> },
      { path: '/patients/:id/edit', element: <EditPatientPage /> },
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

describe('PatientsPage', () => {
  it('shows the recent patients, then searches with the text in the body', async () => {
    serve({
      'GET /api/patients': () => json(200, { data: [ioana, andrei] }),
      'POST /api/patients/search': (body) =>
        json(200, {
          data: (body as { query: string }).query === 'popa' ? [andrei] : [],
        }),
    });
    const router = renderAt('/patients');
    expect(screen.getByText('Se încarcă…')).toBeTruthy();
    expect(await screen.findByText('Popescu Ioana')).toBeTruthy();
    expect(screen.getByText('0712 345 678 · 23.12.1990')).toBeTruthy();
    expect(screen.getByText('Modificați recent')).toBeTruthy();

    const box = screen.getByPlaceholderText('Caută după nume sau telefon');
    fireEvent.change(box, { target: { value: ' popa ' } });
    await waitFor(() => expect(screen.queryByText('Popescu Ioana')).toBeNull());
    expect(screen.getByText('Popa Andrei')).toBeTruthy();
    expect(screen.getByText('Rezultate')).toBeTruthy();
    expect(sent('POST', '/api/patients/search')).toEqual({ query: 'popa' });

    fireEvent.change(box, { target: { value: 'nimeni' } });
    expect(await screen.findByText('Niciun pacient găsit.')).toBeTruthy();

    fireEvent.change(box, { target: { value: '' } });
    fireEvent.click(await screen.findByText('Popa Andrei'));
    expect(router.state.location.pathname).toBe('/patients/p2');
  });

  it('says when there are no patients yet or the list failed', async () => {
    serve({ 'GET /api/patients': () => json(200, { data: [] }) });
    renderAt('/patients');
    expect(
      await screen.findByText('Nu ai adăugat încă niciun pacient.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Pacient nou' }).getAttribute('href'),
    ).toBe('/patients/new');
  });

  it('shows a failed load', async () => {
    serve({ 'GET /api/patients': () => Promise.reject(new TypeError('x')) });
    renderAt('/patients');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nu există conexiune la internet.',
    );
  });

  it('waits for typing to pause before searching', async () => {
    vi.useFakeTimers();
    try {
      serve({
        'GET /api/patients': () => json(200, { data: [] }),
        'POST /api/patients/search': () => json(200, { data: [] }),
      });
      const router = createMemoryRouter(
        [{ path: '/', element: <PatientsPage /> }],
        { initialEntries: ['/'] },
      );
      render(<RouterProvider router={router} />);
      const box = screen.getByPlaceholderText('Caută după nume sau telefon');
      fireEvent.change(box, { target: { value: 'po' } });
      fireEvent.change(box, { target: { value: 'pop' } });
      await act(() => vi.advanceTimersByTimeAsync(299));
      expect(
        fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/search')),
      ).toHaveLength(0);
      await act(() => vi.advanceTimersByTimeAsync(1));
      const searches = fetchMock.mock.calls.filter(([url]) =>
        String(url).endsWith('/search'),
      );
      expect(searches).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('PatientDetailPage', () => {
  it('shows the record with the medical notes and the age', async () => {
    serve({
      'GET /api/patients/p1': () => json(200, { data: ioana }),
      'GET /api/patients/p1/image-consent': () =>
        json(200, {
          data: {
            allowed: true,
            documentId: 'c1',
            templateName: 'Toxină botulinică',
            signedAt: '2026-12-26T22:30:00.000Z',
          },
        }),
    });
    renderAt('/patients/p1');
    expect(
      await screen.findByRole('heading', { name: 'Popescu Ioana' }),
    ).toBeTruthy();
    expect(screen.getByText('Număr pacient')).toBeTruthy();
    expect(screen.getByText('P0042')).toBeTruthy();
    // Birthday is tomorrow: still 35.
    expect(screen.getByText('23.12.1990 (35 ani)')).toBeTruthy();
    expect(screen.getByText('Observații')).toBeTruthy();
    expect(screen.getByText(/Alergii: penicilină/)).toBeTruthy();
    expect(screen.queryByText('Alergii')).toBeNull();
    expect(screen.getByText('Str. Exemplu nr. 1, Galați')).toBeTruthy();
    expect(await screen.findByText('Da, are acord')).toBeTruthy();
    // Signed past midnight in Bucharest: the 27th.
    expect(
      screen.getByText('din „Toxină botulinică”, semnat la 27.12.2026'),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Editează' }).getAttribute('href'),
    ).toBe('/patients/p1/edit');
  });

  it('shows dashes for empty fields', async () => {
    serve({
      'GET /api/patients/p2': () =>
        json(200, {
          data: {
            ...ioana,
            ...andrei,
            email: null,
            address: null,
            medicalNotes: null,
          },
        }),
    });
    renderAt('/patients/p2');
    await screen.findByRole('heading', { name: 'Popa Andrei' });
    expect(screen.getAllByText('—')).toHaveLength(5);
    expect(
      await screen.findByText(
        'Nu se știe încă: niciun formular de consimțământ semnat',
      ),
    ).toBeTruthy();
  });

  it('shows a refusal to publish images, or why it is unknown', async () => {
    let answer = json(200, {
      data: {
        allowed: false,
        documentId: 'c1',
        templateName: 'Augmentare buze',
        signedAt: '2026-12-20T10:00:00.000Z',
      },
    });
    serve({
      'GET /api/patients/p1': () => json(200, { data: ioana }),
      'GET /api/patients/p1/image-consent': () => answer,
    });
    renderAt('/patients/p1');
    expect(await screen.findByText('Nu are acord')).toBeTruthy();
    cleanup();
    answer = fail('internal_error', 500);
    renderAt('/patients/p1');
    expect(
      await screen.findByText('Postare imagini pe Instagram'),
    ).toBeTruthy();
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('alert')
          .some(
            (a) => a.textContent === 'A apărut o eroare. Încearcă din nou.',
          ),
      ).toBe(true),
    );
  });

  it('says when the patient is not found', async () => {
    serve({ 'GET /api/patients/zz': () => fail('not_found', 404) });
    renderAt('/patients/zz');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nu am găsit ce ai căutat.',
    );
    expect(screen.getByRole('link', { name: '← Pacienți' })).toBeTruthy();
  });
});

describe('deleting a patient', () => {
  const counts = {
    appointments: 3,
    photos: 2,
    consents: 2,
    signedConsents: 1,
  };

  async function openDialog() {
    renderAt('/patients/p1');
    await screen.findByRole('heading', { name: 'Popescu Ioana' });
    fireEvent.click(screen.getByRole('button', { name: 'Șterge pacientul' }));
    return screen.getByRole('alertdialog', { name: 'Ștergi pacientul?' });
  }

  it('warns what goes with the record, then deletes and goes back to the list', async () => {
    let deleted = false;
    serve({
      'GET /api/patients/p1': () => json(200, { data: ioana }),
      'GET /api/patients/p1/history-counts': () => json(200, { data: counts }),
      'DELETE /api/patients/p1': () => {
        deleted = true;
        return new Response(null, { status: 204 });
      },
      'GET /api/patients': () => json(200, { data: [] }),
    });
    const dialog = await openDialog();
    expect(
      within(dialog).getByText(/fișa pacientului Popescu Ioana/),
    ).toBeTruthy();
    expect(await within(dialog).findByText('Programări: 3')).toBeTruthy();
    expect(within(dialog).getByText('Fotografii: 2')).toBeTruthy();
    expect(
      within(dialog).getByText(
        'Consimțăminte și fișe post procedură: 2 (semnate: 1)',
      ),
    ).toBeTruthy();
    expect(within(dialog).getByText(/nu poate fi anulată/)).toBeTruthy();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Șterge definitiv' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Pacienți' }),
    ).toBeTruthy();
    expect(deleted).toBe(true);
  });

  it('closes without deleting on Renunță or Escape', async () => {
    serve({
      'GET /api/patients/p1': () => json(200, { data: ioana }),
      'GET /api/patients/p1/history-counts': () => json(200, { data: counts }),
    });
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Renunță' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Șterge pacientul' }));
    await screen.findByText('Programări: 3');
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(
      fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE'),
    ).toBe(false);
  });

  it('shows errors and keeps the confirm button off without counts', async () => {
    serve({
      'GET /api/patients/p1': () => json(200, { data: ioana }),
      'GET /api/patients/p1/history-counts': () => fail('network', 500),
    });
    const dialog = await openDialog();
    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'Nu există conexiune la internet.',
    );
    expect(
      within(dialog)
        .getByRole('button', { name: 'Șterge definitiv' })
        .hasAttribute('disabled'),
    ).toBe(true);
  });

  it('stays open with the error when the deletion fails', async () => {
    serve({
      'GET /api/patients/p1': () => json(200, { data: ioana }),
      'GET /api/patients/p1/history-counts': () => json(200, { data: counts }),
      'DELETE /api/patients/p1': () => fail('photos_unavailable', 503),
    });
    const dialog = await openDialog();
    await within(dialog).findByText('Programări: 3');
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Șterge definitiv' }),
    );
    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'Fotografiile nu sunt încă pornite pe server.',
    );
    expect(
      within(dialog)
        .getByRole('button', { name: 'Șterge definitiv' })
        .hasAttribute('disabled'),
    ).toBe(false);
  });
});

describe('patient form', () => {
  const scrollIntoView = vi.fn();
  beforeEach(() => {
    scrollIntoView.mockReset();
    // jsdom has no scrolling.
    Element.prototype.scrollIntoView = scrollIntoView;
  });
  it('adds a patient and opens the record with the procedure pop-up', async () => {
    serve({
      'POST /api/patients': (body) =>
        json(201, { data: { ...ioana, ...(body as object), id: 'p9' } }),
      'GET /api/patients/p9': () => json(200, { data: { ...ioana, id: 'p9' } }),
      'GET /api/consent-templates': () => json(200, { data: [] }),
    });
    const router = renderAt('/patients/new');
    const form = screen.getByRole('form', { name: 'Pacient nou' });
    const set = (label: RegExp | string, value: string) =>
      fireEvent.change(within(form).getByLabelText(label), {
        target: { value },
      });
    const save = () =>
      fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));

    const input = (label: RegExp | string) =>
      within(form).getByLabelText(label) as HTMLInputElement;
    const highlighted = () =>
      within(form)
        .queryAllByRole('textbox')
        .concat(Array.from(form.querySelectorAll('input[type="date"]')))
        .filter((el) => el.getAttribute('aria-invalid') === 'true')
        .map((el) => el.closest('label')?.firstChild?.textContent);

    expect(input('Nume (obligatoriu)').required).toBe(true);
    expect(input('Domiciliu / reședință').required).toBe(false);
    save();
    // Everything required is highlighted; the cursor goes to the first one.
    expect(within(form).getByRole('alert').textContent).toBe(
      'Unele câmpuri nu sunt completate corect. Le-am evidențiat mai sus.',
    );
    expect(new Set(highlighted())).toEqual(
      new Set(['Nume', 'Prenume', 'Telefon', 'E-mail', 'Data nașterii']),
    );
    expect(document.activeElement).toBe(input(/^Nume/));
    expect(scrollIntoView.mock.contexts).toEqual([input(/^Nume/)]);
    expect(input(/^Nume/).className).toContain('border-alert');
    expect(
      document.getElementById(
        String(input(/^Telefon/).getAttribute('aria-describedby')),
      )?.textContent,
    ).toBe('Completează telefonul.');
    expect(fetchMock).not.toHaveBeenCalled();

    // A fixed field loses its highlight right away.
    set(/^Nume/, 'Popescu');
    expect(input(/^Nume/).getAttribute('aria-invalid')).toBeNull();
    expect(input(/^Nume/).className).not.toContain('border-alert');
    set(/^Prenume/, 'Ioana');
    set(/^E-mail/, 'nu-e-email');
    save();
    expect(document.activeElement).toBe(input(/^Telefon/));
    expect(
      within(form).getByText('Adresa de e-mail nu este validă.'),
    ).toBeTruthy();
    set(/^E-mail/, 'Ioana@Example.com');
    set(/^Telefon/, '0712345678');
    set(/^Data nașterii/, '1990-12-23');
    set('Domiciliu / reședință', 'Str. Exemplu nr. 1, Galați');
    set('Observații', 'Hipertensiune');
    expect(highlighted()).toEqual([]);
    save();

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/patients/p9'),
    );
    expect(sent('POST', '/api/patients')).toEqual({
      lastName: 'Popescu',
      firstName: 'Ioana',
      phone: '0712345678',
      email: 'ioana@example.com',
      birthDate: '1990-12-23',
      address: 'Str. Exemplu nr. 1, Galați',
      medicalNotes: 'Hipertensiune',
    });

    // The record opens with "Alege procedura" already up, to go on with the
    // consents; "Mai târziu" leaves it for patients with no procedure now.
    const dialog = await screen.findByRole('dialog', {
      name: 'Procedură nouă',
    });
    // The one-time flag is gone, so a reload or Back will not reopen it.
    await waitFor(() => expect(router.state.location.state).toBeNull());
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mai târziu' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // Opened by hand, the pop-up keeps its usual Renunță.
    fireEvent.click(screen.getByRole('button', { name: 'Procedură' }));
    expect(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Renunță',
      }),
    ).toBeTruthy();
  });

  it('cancels a new patient back to the list', async () => {
    serve({ 'GET /api/patients': () => json(200, { data: [] }) });
    const router = renderAt('/patients/new');
    fireEvent.click(screen.getByRole('button', { name: 'Renunță' }));
    expect(router.state.location.pathname).toBe('/patients');
  });

  it('edits a patient, showing a refused save first', async () => {
    let answer = fail('internal_error', 500);
    serve({
      'GET /api/patients/p1': () => json(200, { data: ioana }),
      'PUT /api/patients/p1': () => answer,
    });
    const router = renderAt('/patients/p1/edit');
    const form = await screen.findByRole('form', {
      name: 'Editează pacientul',
    });
    expect(
      (within(form).getByLabelText(/^Prenume/) as HTMLInputElement).value,
    ).toBe('Ioana');
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
    answer = json(200, { data: ioana });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/patients/p1'),
    );
    expect(sent('PUT', '/api/patients/p1')).toMatchObject({
      medicalNotes: 'Alergii: penicilină\nTratament zilnic',
    });
    expect(sent('PUT', '/api/patients/p1')).not.toHaveProperty(
      'photoConsentOn',
    );
    // Only a new patient gets the procedure pop-up.
    await screen.findByRole('button', { name: 'Procedură' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks for the required fields an older patient lacks, at edit', async () => {
    serve({
      'GET /api/patients/p1': () =>
        json(200, { data: { ...ioana, email: null, birthDate: null } }),
    });
    renderAt('/patients/p1/edit');
    const form = await screen.findByRole('form', {
      name: 'Editează pacientul',
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect(document.activeElement).toBe(within(form).getByLabelText(/^E-mail/));
    expect(
      within(form).getByText('Completează adresa de e-mail.'),
    ).toBeTruthy();
    expect(within(form).getByText('Completează data nașterii.')).toBeTruthy();
    expect(
      within(form)
        .getByLabelText(/^Telefon/)
        .getAttribute('aria-invalid'),
    ).toBeNull();
    expect(
      fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT'),
    ).toBe(false);
  });

  it('cancels an edit back to the record', async () => {
    serve({ 'GET /api/patients/p1': () => json(200, { data: ioana }) });
    const router = renderAt('/patients/p1/edit');
    fireEvent.click(await screen.findByRole('button', { name: 'Renunță' }));
    expect(router.state.location.pathname).toBe('/patients/p1');
  });

  it('shows why an edit cannot open', async () => {
    serve({ 'GET /api/patients/zz': () => fail('not_found', 404) });
    renderAt('/patients/zz/edit');
    expect(screen.getByText('Se încarcă…')).toBeTruthy();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nu am găsit ce ai căutat.',
    );
  });
});

describe('ageOn', () => {
  it('counts whole years', () => {
    expect(ageOn('1990-12-22', today)).toBe(36);
    expect(ageOn('1990-12-23', today)).toBe(35);
    expect(ageOn('1990-11-30', today)).toBe(36);
    expect(ageOn('1991-01-01', today)).toBe(35);
  });
});
