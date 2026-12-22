import { render, screen } from '@testing-library/react';
import { SiteHeader } from './site-header';

describe('SiteHeader', () => {
  const baseProps = {
    logoSrc: '/logo.svg',
    name: 'Clinica Exemplu',
    subtitle: 'by Dr. Test',
    ctaLabel: 'Contact',
    onCtaClick: () => undefined,
  };

  it('links to an anchor on the current page by default', () => {
    render(
      <SiteHeader {...baseProps} links={[{ id: 'despre', label: 'Despre' }]} />,
    );

    expect(
      screen.getByRole('link', { name: 'Despre' }).getAttribute('href'),
    ).toBe('#despre');
  });

  it('uses the full href and marks the current page', () => {
    render(
      <SiteHeader
        {...baseProps}
        links={[
          { id: 'despre', label: 'Despre', href: '/despre', current: true },
          { id: 'contact', label: 'Contact', href: '/contact' },
        ]}
      />,
    );

    const about = screen.getByRole('link', { name: 'Despre' });
    expect(about.getAttribute('href')).toBe('/despre');
    expect(about.getAttribute('aria-current')).toBe('page');
    expect(
      screen
        .getByRole('link', { name: 'Contact' })
        .getAttribute('aria-current'),
    ).toBeNull();
  });

  it('keeps the wine brand colours unless others are given', () => {
    const { rerender } = render(<SiteHeader {...baseProps} links={[]} />);
    expect(screen.getByText('Clinica Exemplu').className).toContain(
      'text-wine',
    );
    expect(screen.getByText('by Dr. Test').className).toContain('text-muted');

    rerender(
      <SiteHeader
        {...baseProps}
        links={[]}
        nameClassName="text-slate"
        subtitleClassName="text-slate-muted"
      />,
    );
    const name = screen.getByText('Clinica Exemplu');
    expect(name.className).toContain('text-slate');
    expect(name.className).not.toContain('text-wine');
    expect(screen.getByText('by Dr. Test').className).toContain(
      'text-slate-muted',
    );
  });
});
