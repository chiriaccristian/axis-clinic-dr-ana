import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WorkFiles } from './work-files';
import { fileContentType, shrinkForUpload } from './photo-shrink';

// Fictional data only.
const photo = {
  id: 'f1',
  kind: 'photo',
  contentType: 'image/jpeg',
  sizeBytes: 2048,
  uploadedBy: 'tehnician.test',
  createdAt: '2026-12-19T08:30:00Z',
  url: 'https://download.test/f1',
  canDelete: true,
};
const pdf = {
  ...photo,
  id: 'f2',
  kind: 'document',
  contentType: 'application/pdf',
  url: 'https://download.test/f2',
  canDelete: false,
};

type Route = (init?: RequestInit) => [number, unknown];

function fakeFetch(routes: Record<string, Route>) {
  const calls: string[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    calls.push(key);
    const route = routes[key];
    if (!route) throw new Error(`Unexpected request ${key}`);
    const [status, body] = route(init);
    return new Response(status === 204 ? null : JSON.stringify(body), {
      status,
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WorkFiles', () => {
  it('shows photos and PDFs with who added them', async () => {
    fakeFetch({
      'GET /api/works/w1/files': () => [200, { data: [photo, pdf] }],
    });
    render(<WorkFiles workId="w1" />);
    expect(
      await screen.findByRole('button', { name: 'Deschide poza 1' }),
    ).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Document PDF 1' });
    expect(link.getAttribute('href')).toBe('https://download.test/f2');
    expect(screen.getByText(/Adăugat de tehnician.test, 19.12/)).toBeTruthy();
    // Not the uploader nor a manager: no delete button on the PDF.
    expect(screen.queryByRole('button', { name: 'Șterge' })).toBeNull();
  });

  it('says when a work has no files', async () => {
    fakeFetch({ 'GET /api/works/w1/files': () => [200, { data: [] }] });
    render(<WorkFiles workId="w1" />);
    expect(
      await screen.findByText('Nu sunt poze sau documente la această lucrare.'),
    ).toBeTruthy();
  });

  it('uploads a picked file to the signed link, then confirms it', async () => {
    let listed: unknown[] = [];
    let sentType: string | null = null;
    const calls = fakeFetch({
      'GET /api/works/w1/files?tenantId=lab': () => [200, { data: listed }],
      'POST /api/works/w1/files?tenantId=lab': (init) => {
        sentType = JSON.parse(String(init?.body)).contentType;
        return [
          201,
          { data: { fileId: 'f9', uploadUrl: 'https://up.test/x' } },
        ];
      },
      'PUT https://up.test/x': () => [200, {}],
      'POST /api/works/w1/files/f9/confirm?tenantId=lab': () => {
        listed = [{ ...photo, id: 'f9' }];
        return [200, { data: listed[0] }];
      },
    });
    render(<WorkFiles workId="w1" tenantId="lab" />);
    await screen.findByText(/Nu sunt poze/);
    const input = screen.getByLabelText('Adaugă poze sau PDF', {
      selector: 'input',
    });
    fireEvent.change(input, {
      target: {
        files: [new File(['%PDF'], 'comanda.pdf', { type: 'application/pdf' })],
      },
    });
    await screen.findByRole('button', { name: 'Deschide poza 1' });
    expect(sentType).toBe('application/pdf');
    expect(calls).toContain('PUT https://up.test/x');
  });

  it('explains a refused upload', async () => {
    fakeFetch({
      'GET /api/works/w1/files': () => [200, { data: [] }],
      'POST /api/works/w1/files': () => [
        400,
        { error: { code: 'work_files_full', message: 'Invalid input' } },
      ],
    });
    render(<WorkFiles workId="w1" />);
    await screen.findByText(/Nu sunt poze/);
    fireEvent.change(
      screen.getByLabelText('Fă o poză', { selector: 'input' }),
      {
        target: {
          files: [new File(['x'], 'poza.jpg', { type: 'image/jpeg' })],
        },
      },
    );
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /deja 40 de fișiere/,
    );
  });

  it('opens a photo full screen and deletes it after a confirm', async () => {
    let listed: unknown[] = [photo, { ...photo, id: 'f3', canDelete: false }];
    fakeFetch({
      'GET /api/works/w1/files': () => [200, { data: listed }],
      'DELETE /api/works/w1/files/f1': () => {
        listed = [];
        return [204, null];
      },
    });
    render(<WorkFiles workId="w1" />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Deschide poza 1' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Poza 1 din 2' });
    expect(dialog).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Poza următoare' }));
    expect(screen.getByRole('dialog', { name: 'Poza 2 din 2' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Șterge' })).toBeNull();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.click(screen.getByRole('button', { name: 'Șterge' }));
    fireEvent.click(screen.getByRole('button', { name: 'Da, șterge' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await screen.findByText(/Nu sunt poze/);
  });

  it('closes the viewer with Escape', async () => {
    fakeFetch({ 'GET /api/works/w1/files': () => [200, { data: [photo] }] });
    render(<WorkFiles workId="w1" />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Deschide poza 1' }),
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('photo shrinking', () => {
  it('names HEIC files that came without a type', () => {
    expect(fileContentType(new File(['x'], 'IMG_1.HEIC'))).toBe('image/heic');
    expect(fileContentType(new File(['x'], 'nota.txt'))).toBe('');
  });

  it('leaves PDFs and undecodable photos unchanged', async () => {
    const doc = new File(['%PDF'], 'a.pdf', { type: 'application/pdf' });
    expect(await shrinkForUpload(doc)).toEqual({
      blob: doc,
      contentType: 'application/pdf',
    });
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new Error('cannot decode');
      }),
    );
    const heic = new File(['x'], 'a.heic', { type: 'image/heic' });
    expect(await shrinkForUpload(heic)).toEqual({
      blob: heic,
      contentType: 'image/heic',
    });
  });
});
