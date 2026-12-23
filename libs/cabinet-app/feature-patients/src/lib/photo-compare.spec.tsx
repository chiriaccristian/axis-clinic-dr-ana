import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { PatientPhotos } from './patient-photos';

const fetchMock = vi.fn<typeof fetch>();
const photo = (id: string, takenAt: string) => ({
  id,
  contentType: 'image/jpeg',
  sizeBytes: 1000,
  takenAt,
  url: `https://view.test/${id}.jpg`,
});
// Newest first, as the API lists them.
const photos = [
  photo('f3', '2027-02-10T08:00:00.000Z'),
  photo('f2', '2026-12-20T08:00:00.000Z'),
  photo('f1', '2026-11-02T08:00:00.000Z'),
];

function renderPhotos(list = photos) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ data: list }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  const router = createMemoryRouter(
    [{ path: '/', element: <PatientPhotos patientId="p1" hasConsent /> }],
    { initialEntries: ['/'] },
  );
  render(<RouterProvider router={router} />);
}

const choose = (when: string) =>
  fireEvent.click(
    screen.getByRole('button', { name: `Alege fotografia din ${when}` }),
  );

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('photo comparison', () => {
  it('needs at least two photos', async () => {
    renderPhotos([photos[0]]);
    await screen.findByAltText('Fotografie clinică din 10 feb., 10:00');
    expect(
      screen.queryByRole('button', { name: 'Compară două fotografii' }),
    ).toBeNull();
  });

  it('picks two photos and shows the earlier one as before', async () => {
    renderPhotos();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Compară două fotografii' }),
    );
    expect(screen.getByText('Atinge două fotografii.')).toBeTruthy();
    // While picking, a tile selects instead of opening the photo.
    expect(screen.queryByRole('link')).toBeNull();
    choose('10 feb., 10:00');
    choose('2 nov., 10:00');
    // A tap on a picked photo unpicks it; a third is ignored while two are picked.
    choose('2 nov., 10:00');
    expect(
      screen
        .getByRole('button', { name: 'Alege fotografia din 2 nov., 10:00' })
        .getAttribute('aria-pressed'),
    ).toBe('false');
    choose('2 nov., 10:00');

    const compare = screen.getByRole('region', { name: 'Comparație' });
    expect(screen.queryByText('Atinge două fotografii.')).toBeNull();
    const figures = within(compare)
      .getAllByRole('figure')
      .map((f) => f.textContent);
    expect(figures).toEqual(['Înainte · 2 nov.', 'După · 10 feb.']);
    expect(
      (within(compare).getByAltText('Înainte · 2 nov.') as HTMLImageElement)
        .src,
    ).toBe('https://view.test/f1.jpg');
    choose('20 dec., 10:00');
    expect(
      screen
        .getByRole('button', { name: 'Alege fotografia din 20 dec., 10:00' })
        .getAttribute('aria-pressed'),
    ).toBe('false');

    fireEvent.click(within(compare).getByRole('button', { name: 'Suprapus' }));
    const slider = within(compare).getByRole('slider', {
      name: 'Linia dintre înainte și după',
    });
    const after = within(compare).getByAltText('După · 10 feb.');
    expect(after.style.clipPath).toBe('inset(0 0 0 50%)');
    fireEvent.change(slider, { target: { value: '20' } });
    expect(after.style.clipPath).toBe('inset(0 0 0 20%)');
    fireEvent.click(within(compare).getByRole('button', { name: 'Alăturat' }));
    expect(within(compare).getAllByRole('figure')).toHaveLength(2);

    fireEvent.click(within(compare).getByRole('button', { name: 'Închide' }));
    expect(screen.queryByRole('region', { name: 'Comparație' })).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });

  it('can stop picking', async () => {
    renderPhotos();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Compară două fotografii' }),
    );
    choose('20 dec., 10:00');
    fireEvent.click(screen.getByRole('button', { name: 'Renunță' }));
    expect(
      screen.getByRole('button', { name: 'Compară două fotografii' }),
    ).toBeTruthy();
  });
});
