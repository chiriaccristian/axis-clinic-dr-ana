import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {
  browserSupportsWebAuthn,
  startRegistration,
} from '@simplewebauthn/browser';
import type { PasskeyInfo } from '@org/cabinet-models';
import { guessDeviceName, PasskeysSection } from './passkeys-section';

vi.mock('@simplewebauthn/browser', () => ({
  browserSupportsWebAuthn: vi.fn(() => true),
  startAuthentication: vi.fn(),
  startRegistration: vi.fn(async () => ({ id: 'cred' })),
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

const phone: PasskeyInfo = {
  id: 'p1',
  name: 'Telefon Ana',
  createdAt: '2026-12-20T10:00:00.000Z',
  lastUsedAt: '2026-12-28T10:00:00.000Z',
};
const tablet: PasskeyInfo = {
  id: 'p2',
  name: 'Tabletă cabinet',
  createdAt: '2026-12-21T10:00:00.000Z',
  lastUsedAt: null,
};

type Handler = (body: unknown) => Response;
function serve(routes: Record<string, Handler>, passkeys = true) {
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`;
    const handler =
      routes[key] ??
      (key === 'GET /api/auth/config'
        ? () => json(200, { data: { googleClientId: 'id', passkeys } })
        : undefined);
    if (!handler) throw new Error(`unexpected ${key}`);
    return handler(
      typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    );
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('guessDeviceName', () => {
  it('names phones, tablets and computers', () => {
    expect(guessDeviceName('Mozilla (iPhone; CPU iPhone OS 18)', 5)).toBe(
      'Telefon',
    );
    expect(guessDeviceName('Mozilla (Linux; Android 15) Mobile', 5)).toBe(
      'Telefon',
    );
    expect(guessDeviceName('Mozilla (Linux; Android 15) Safari', 5)).toBe(
      'Tabletă',
    );
    expect(guessDeviceName('Mozilla (iPad; CPU OS 18)', 5)).toBe('Tabletă');
    expect(guessDeviceName('Mozilla (Macintosh; Intel Mac OS X)', 5)).toBe(
      'Tabletă',
    );
    expect(guessDeviceName('Mozilla (Macintosh; Intel Mac OS X)', 0)).toBe(
      'Computer',
    );
  });
});

describe('PasskeysSection', () => {
  it('lists my devices with when they were added and last used', async () => {
    serve({
      'GET /api/auth/passkeys': () => json(200, { data: [phone, tablet] }),
    });
    render(<PasskeysSection />);
    expect(await screen.findByText('Telefon Ana')).toBeTruthy();
    expect(
      screen.getByText(/Adăugat 20 dec\.? · folosit ultima dată 28 dec\.?/),
    ).toBeTruthy();
    expect(screen.getByText(/nefolosit încă/)).toBeTruthy();
  });

  it('adds this device under the name I give it', async () => {
    let devices = [phone];
    serve({
      'GET /api/auth/passkeys': () => json(200, { data: devices }),
      'POST /api/auth/passkeys/register/options': () =>
        json(200, { data: { challenge: 'c' } }),
      'POST /api/auth/passkeys': (body) => {
        expect(body).toEqual({ response: { id: 'cred' }, name: 'Tableta mea' });
        devices = [phone, { ...tablet, name: 'Tableta mea' }];
        return json(201, { data: devices[1] });
      },
    });
    render(<PasskeysSection />);
    expect(await screen.findByText('Telefon Ana')).toBeTruthy();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Adaugă acest dispozitiv' }),
    );
    const form = screen.getByRole('form', { name: 'Adaugă acest dispozitiv' });
    fireEvent.change(within(form).getByLabelText('Numele dispozitivului'), {
      target: { value: '  Tableta mea ' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect(await screen.findByText('Tableta mea')).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('checks the name, shows a refusal and can cancel', async () => {
    vi.mocked(startRegistration).mockRejectedValueOnce(
      Object.assign(new Error('x'), {
        name: 'InvalidStateError',
        code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED',
      }),
    );
    serve({
      'GET /api/auth/passkeys': () => json(200, { data: [] }),
      'POST /api/auth/passkeys/register/options': () =>
        json(200, { data: { challenge: 'c' } }),
    });
    render(<PasskeysSection />);
    expect(await screen.findByText('Niciun dispozitiv adăugat.')).toBeTruthy();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Adaugă acest dispozitiv' }),
    );
    const form = screen.getByRole('form');
    const input = within(form).getByLabelText('Numele dispozitivului');
    fireEvent.change(input, { target: { value: ' ' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect(await within(form).findByRole('alert')).toBeTruthy();

    fireEvent.change(input, { target: { value: 'Telefon' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvează' }));
    expect(
      await within(form).findByText('Acest dispozitiv este deja adăugat.'),
    ).toBeTruthy();

    fireEvent.click(within(form).getByRole('button', { name: 'Renunță' }));
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('removes a device after confirmation, or keeps it', async () => {
    let devices = [phone, tablet];
    serve({
      'GET /api/auth/passkeys': () => json(200, { data: devices }),
      'DELETE /api/auth/passkeys/p2': () => {
        devices = [phone];
        return new Response(null, { status: 204 });
      },
      'DELETE /api/auth/passkeys/p1': () => fail('not_found', 404),
    });
    render(<PasskeysSection />);
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Șterge dispozitivul Tabletă cabinet',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Nu' }));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Șterge dispozitivul Tabletă cabinet',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Da' }));
    await waitFor(() =>
      expect(screen.queryByText('Tabletă cabinet')).toBeNull(),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Șterge dispozitivul Telefon Ana' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Da' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Telefon Ana')).toBeTruthy();
  });

  it('says when it cannot be used here', async () => {
    serve({ 'GET /api/auth/passkeys': () => json(200, { data: [] }) }, false);
    render(<PasskeysSection />);
    expect(await screen.findByText(/Nu se poate folosi aici/)).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Adaugă acest dispozitiv' }),
    ).toBeNull();
  });

  it('is off when the browser lacks it or the config fails', async () => {
    vi.mocked(browserSupportsWebAuthn).mockReturnValueOnce(false);
    serve({ 'GET /api/auth/passkeys': () => json(200, { data: [] }) });
    const first = render(<PasskeysSection />);
    expect(await screen.findByText(/Nu se poate folosi aici/)).toBeTruthy();
    first.unmount();

    serve({
      'GET /api/auth/config': () => fail('internal', 500),
      'GET /api/auth/passkeys': () => fail('internal', 500),
    });
    render(<PasskeysSection />);
    expect(await screen.findByText(/Nu se poate folosi aici/)).toBeTruthy();
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('ignores a late config answer after leaving', async () => {
    let answer: (value: Response) => void = () => undefined;
    fetchMock.mockImplementation((input) =>
      String(input) === '/api/auth/config'
        ? new Promise((resolve) => (answer = resolve))
        : Promise.resolve(json(200, { data: [] })),
    );
    const { unmount } = render(<PasskeysSection />);
    unmount();
    answer(json(200, { data: { googleClientId: 'id', passkeys: true } }));
    await Promise.resolve();
  });
});
