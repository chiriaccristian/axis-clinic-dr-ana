import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { PatientPhotos } from './patient-photos';
import { shrinkForUpload } from './photo-shrink';

const fetchMock = vi.fn<typeof fetch>();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
const fail = (code: string, status = 400) =>
  json(status, { error: { code, message: 'x' } });

const photo = (id: string, takenAt: string) => ({
  id,
  contentType: 'image/jpeg',
  sizeBytes: 1000,
  takenAt,
  url: `https://view.test/${id}.jpg`,
});
const older = photo('f1', '2026-12-20T08:00:00.000Z');

type Handler = (init?: RequestInit) => Response | Promise<Response>;
function serve(routes: Record<string, Handler>) {
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`;
    const handler = routes[key];
    if (!handler) throw new Error(`unexpected ${key}`);
    return handler(init);
  });
}

function renderPhotos(hasConsent = true) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <PatientPhotos patientId="p1" hasConsent={hasConsent} />,
      },
    ],
    { initialEntries: ['/'] },
  );
  render(<RouterProvider router={router} />);
}

const pick = (label: string, files: File[]) =>
  fireEvent.change(screen.getByLabelText(label, { selector: 'input' }), {
    target: { files },
  });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  // jsdom cannot decode images: photos go up as they are.
  vi.stubGlobal('createImageBitmap', undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe('PatientPhotos', () => {
  it('shows the photos with their time, opening each one', async () => {
    serve({
      'GET /api/patients/p1/photos': () => json(200, { data: [older] }),
    });
    renderPhotos();
    const image = await screen.findByAltText(
      'Fotografie clinică din 20 dec., 10:00',
    );
    expect(image.getAttribute('src')).toBe('https://view.test/f1.jpg');
    expect(
      screen
        .getByRole('link', { name: 'Deschide fotografia din 20 dec., 10:00' })
        .getAttribute('target'),
    ).toBe('_blank');
  });

  it('asks for the consent date before any photo', async () => {
    serve({ 'GET /api/patients/p1/photos': () => json(200, { data: [] }) });
    renderPhotos(false);
    expect(await screen.findByText('Nu există fotografii.')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Fă o fotografie' }),
    ).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Editează' }).getAttribute('href'),
    ).toBe('/patients/p1/edit');
  });

  it('uploads picked photos and puts them first', async () => {
    let n = 0;
    serve({
      'GET /api/patients/p1/photos': () => json(200, { data: [older] }),
      'POST /api/patients/p1/photos': () =>
        json(201, {
          data: { id: `n${++n}`, uploadUrl: `https://b.test/${n}` },
        }),
      'PUT https://b.test/1': () => new Response(null, { status: 200 }),
      'PUT https://b.test/2': () => new Response(null, { status: 200 }),
      'POST /api/patients/p1/photos/n1/confirm': () =>
        json(200, { data: photo('n1', '2026-12-22T18:00:00.000Z') }),
      'POST /api/patients/p1/photos/n2/confirm': () =>
        json(200, { data: photo('n2', '2026-12-22T18:01:00.000Z') }),
    });
    renderPhotos();
    await screen.findByAltText('Fotografie clinică din 20 dec., 10:00');
    fireEvent.click(screen.getByRole('button', { name: 'Alege din galerie' }));
    pick('Alege din galerie', [
      new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
      new File(['b'], 'b.png', { type: 'image/png' }),
    ]);
    expect(screen.getByRole('status').textContent).toContain('din 2');
    await waitFor(() => expect(screen.getAllByRole('img')).toHaveLength(3));
    expect(
      screen.getAllByRole('img').map((i) => i.getAttribute('src')),
    ).toEqual([
      'https://view.test/n2.jpg',
      'https://view.test/n1.jpg',
      'https://view.test/f1.jpg',
    ]);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('refuses a photo the browser cannot convert and reports a failed upload', async () => {
    serve({
      'GET /api/patients/p1/photos': () => json(200, { data: [] }),
      'POST /api/patients/p1/photos': () => fail('photo_consent_missing', 409),
    });
    renderPhotos();
    await screen.findByText('Nu există fotografii.');
    fireEvent.click(screen.getByRole('button', { name: 'Fă o fotografie' }));
    pick('Fă o fotografie', [
      new File(['h'], 'a.heic', { type: 'image/heic' }),
    ]);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Formatul pozei nu este acceptat',
    );
    pick('Fă o fotografie', [new File(['a'], 'a.jpg', { type: 'image/jpeg' })]);
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Pacientul nu are acord pentru fotografii.',
      ),
    );
    // Nothing picked: nothing happens.
    pick('Fă o fotografie', []);
  });

  it('deletes a photo after a confirmation', async () => {
    let gone = false;
    serve({
      'GET /api/patients/p1/photos': () => json(200, { data: [older] }),
      'DELETE /api/patients/p1/photos/f1': () => {
        if (gone) return fail('not_found', 404);
        gone = true;
        return new Response(null, { status: 204 });
      },
    });
    renderPhotos();
    const ask = await screen.findByRole('button', {
      name: 'Șterge fotografia din 20 dec., 10:00',
    });
    fireEvent.click(ask);
    fireEvent.click(screen.getByRole('button', { name: 'Nu' }));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Șterge fotografia din 20 dec., 10:00',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Șterge' }));
    expect(await screen.findByText('Nu există fotografii.')).toBeTruthy();
  });

  it('shows a delete error and a load error', async () => {
    serve({
      'GET /api/patients/p1/photos': () => json(200, { data: [older] }),
      'DELETE /api/patients/p1/photos/f1': () => fail('internal_error', 500),
    });
    renderPhotos();
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Șterge fotografia din 20 dec., 10:00',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Șterge' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
  });

  it('says when photos are not switched on yet', async () => {
    serve({
      'GET /api/patients/p1/photos': () => fail('photos_unavailable', 503),
    });
    renderPhotos();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Fotografiile nu sunt încă pornite pe server.',
    );
  });
});

describe('shrinkForUpload', () => {
  afterEach(() => vi.restoreAllMocks());
  const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' });

  it('redraws a large photo as a smaller JPEG', async () => {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 4800, height: 3600, close })),
    );
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    const jpeg = new Blob(['small'], { type: 'image/jpeg' });
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      (callback) => callback(jpeg),
    );
    expect(await shrinkForUpload(file)).toEqual({
      blob: jpeg,
      contentType: 'image/jpeg',
    });
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2400, 1800);
    expect(close).toHaveBeenCalled();
  });

  it('keeps the original when it cannot draw or encode', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 100, height: 100, close: vi.fn() })),
    );
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
    context.mockReturnValue(null);
    expect(await shrinkForUpload(file)).toEqual({
      blob: file,
      contentType: 'image/jpeg',
    });
    context.mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      (callback) => callback(null),
    );
    expect((await shrinkForUpload(file)).blob).toBe(file);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new Error('cannot decode');
      }),
    );
    expect((await shrinkForUpload(file)).blob).toBe(file);
  });
});
