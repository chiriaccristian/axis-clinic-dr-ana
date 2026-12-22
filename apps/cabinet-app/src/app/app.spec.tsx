import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { App, routes } from './app';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('App', () => {
  it('opens on the agenda with the four sections in the navigation', () => {
    renderAt('/');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Agenda' }),
    ).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'Navigare principală' });
    const names = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(names).toEqual(['Agenda', 'Pacienți', 'Bani', 'Setări']);
    expect(
      within(nav).getByRole('link', { name: 'Agenda' }).className,
    ).toContain('text-wine');
  });

  it('moves between sections from the navigation', () => {
    const router = renderAt('/');
    const nav = screen.getByRole('navigation', { name: 'Navigare principală' });

    fireEvent.click(within(nav).getByRole('link', { name: 'Pacienți' }));
    expect(router.state.location.pathname).toBe('/patients');
    expect(screen.getByRole('heading', { name: 'Pacienți' })).toBeTruthy();

    fireEvent.click(within(nav).getByRole('link', { name: 'Bani' }));
    expect(
      screen.getByRole('heading', { name: 'Încasări și cheltuieli' }),
    ).toBeTruthy();

    fireEvent.click(within(nav).getByRole('link', { name: 'Setări' }));
    expect(screen.getByRole('heading', { name: 'Setări' })).toBeTruthy();
    expect(
      within(nav).getByRole('link', { name: 'Agenda' }).className,
    ).toContain('text-muted');
  });

  it('shows a not-found page with a way back for unknown addresses', () => {
    const router = renderAt('/nothing-here');

    expect(
      screen.getByRole('heading', { name: 'Pagina nu există' }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Înapoi la agendă' }));
    expect(router.state.location.pathname).toBe('/');
  });

  it('renders with the browser router', () => {
    render(<App />);
    expect(screen.getByRole('link', { name: 'Cabinet' })).toBeTruthy();
  });
});
