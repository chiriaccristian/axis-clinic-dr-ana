import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hero, navigation, site } from '../content/site-content';
import App from './app';

describe('App', () => {
  it('shows the main title as the only h1', () => {
    render(<App />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole('heading', { level: 1, name: hero.title }),
    ).toBeTruthy();
  });

  it('has a section for every navigation link', () => {
    const { container } = render(<App />);
    for (const link of navigation.links) {
      expect(container.querySelector(link.href)).not.toBeNull();
    }
  });

  it('links to the CRM app', () => {
    render(<App />);
    const appLink = screen.getByRole('link', { name: 'Intră în aplicație' });
    expect(appLink.getAttribute('href')).toBe(site.appUrl);
  });

  it('shows the demo phone and e-mail as links', () => {
    render(<App />);
    expect(
      screen.getByRole('link', { name: '0749 059 037' }).getAttribute('href'),
    ).toBe('tel:+40749059037');
    expect(
      screen
        .getByRole('link', { name: 'contact@dentaxlab.ro' })
        .getAttribute('href'),
    ).toBe('mailto:contact@dentaxlab.ro');
  });

  it('renders on the server for the pre-rendered page', () => {
    expect(renderToString(<App />)).toContain(hero.title);
  });
});
