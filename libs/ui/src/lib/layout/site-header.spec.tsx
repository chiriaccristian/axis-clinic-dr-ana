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
});
