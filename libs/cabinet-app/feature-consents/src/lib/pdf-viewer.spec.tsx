import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { ConsentPdfPage } from './pdf-viewer';

function renderAt(entries: string[], index: number) {
  const router = createMemoryRouter(
    [
      { path: '/patients/p1', element: <p>Fișa pacientului</p> },
      { path: '/consents/:id', element: <p>Formularul</p> },
      { path: '/consents/:id/pdf', element: <ConsentPdfPage /> },
    ],
    { initialEntries: entries, initialIndex: index },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe('ConsentPdfPage', () => {
  afterEach(() => window.history.replaceState(null, ''));

  it('shows the post sheet inside the app and goes back on Închide', () => {
    renderAt(['/patients/p1', '/consents/d1/pdf?part=post'], 1);
    // The memory router keeps its own history: the page reads the
    // browser's, as the browser router fills it.
    window.history.replaceState({ idx: 1 }, '');
    expect(
      screen.getByTitle('Fișă post procedură (PDF)').getAttribute('src'),
    ).toBe('/api/consents/d1/pdf?part=post');
    expect(document.activeElement?.textContent).toBe('Închide');
    fireEvent.click(screen.getByRole('button', { name: 'Închide' }));
    expect(screen.getByText('Fișa pacientului')).toBeTruthy();
  });

  it('opened on its own, Escape leads to the form', () => {
    const router = renderAt(['/consents/d1/pdf'], 0);
    expect(
      screen.getByRole('dialog', { name: 'Consimțământ semnat (PDF)' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Descarcă' }).getAttribute('href'),
    ).toBe('/api/consents/d1/pdf');
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByText('Formularul')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/consents/d1');
  });

  it('shows the recommendations sheet', () => {
    renderAt(['/consents/d3/pdf?part=recommendations'], 0);
    expect(
      screen.getByTitle('Recomandări după procedură (PDF)').getAttribute('src'),
    ).toBe('/api/consents/d3/pdf?part=recommendations');
  });

  it('treats an unknown history entry as the first one', () => {
    window.history.replaceState('x', '');
    renderAt(['/consents/d2/pdf'], 0);
    fireEvent.click(screen.getByRole('button', { name: 'Închide' }));
    expect(screen.getByText('Formularul')).toBeTruthy();
  });
});
