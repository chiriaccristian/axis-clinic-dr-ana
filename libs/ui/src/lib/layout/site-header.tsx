import { useState } from 'react';
import { cn } from '../utils/cn';
import { Button } from '../ui/button';
import { Container } from './container';

export interface NavLink {
  id: string;
  label: string;
  /** Full link target (e.g. `/despre`). Without it the link is `#id` on the current page. */
  href?: string;
  /** Marks the link of the page or section being viewed. */
  current?: boolean;
}

export interface SiteHeaderProps {
  logoSrc: string;
  name: string;
  subtitle: string;
  /** Colour class of the brand name; replaces the default `text-wine`. */
  nameClassName?: string;
  /** Colour class of the brand subtitle; replaces the default `text-muted`. */
  subtitleClassName?: string;
  links: NavLink[];
  ctaLabel: string;
  onCtaClick: () => void;
  /** Anchor the brand links back to. */
  homeHref?: string;
  /** Prefix applied before the navigation anchors, used on sub-pages. */
  linkHrefBase?: string;
  menuLabel?: string;
  skipLinkLabel?: string;
}

export function SiteHeader({
  logoSrc,
  name,
  subtitle,
  nameClassName = 'text-wine',
  subtitleClassName = 'text-muted',
  links,
  ctaLabel,
  onCtaClick,
  homeHref = '#top',
  linkHrefBase = '',
  menuLabel = 'Meniu',
  skipLinkLabel = 'Sari la conținut',
}: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="relative h-[75px] border-b border-line bg-ivory md:h-[92px]">
      <a
        href={homeHref}
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-20 focus:bg-ivory focus:p-2 focus:text-wine"
      >
        {skipLinkLabel}
      </a>
      <Container className="flex h-full min-w-0 items-center justify-between gap-2">
        <a href={homeHref} className="flex min-w-0 items-center gap-2 md:gap-3">
          <img
            src={logoSrc}
            alt={name}
            className="block h-[36px] w-[36px] shrink-0 md:h-[42px] md:w-[42px]"
          />
          <span className="min-w-0">
            <strong
              className={cn(
                'block truncate text-[11px] tracking-[0.12em] uppercase md:text-[12px] md:tracking-[0.08em] lg:text-[13px] lg:tracking-[0.12em] xl:text-[15px] xl:tracking-[0.18em]',
                nameClassName,
              )}
            >
              {name}
            </strong>{' '}
            <small
              className={cn(
                'mt-1 block truncate text-[7px] tracking-[0.18em] uppercase md:text-[8px] md:tracking-[0.14em] lg:tracking-[0.2em] xl:tracking-[0.26em]',
                subtitleClassName,
              )}
            >
              {subtitle}
            </small>
          </span>
        </a>

        <div className="flex shrink-0 items-center gap-2 min-[1100px]:hidden">
          <Button
            variant="icon"
            aria-label={menuLabel}
            aria-expanded={menuOpen}
            aria-controls="site-nav"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <span aria-hidden="true">{menuOpen ? '×' : '☰'}</span>
          </Button>
        </div>

        <nav
          id="site-nav"
          aria-label={menuLabel}
          className={cn(
            'absolute inset-x-0 top-full z-[5] flex-col items-start gap-8 border-b border-line bg-ivory px-5 py-[23px] text-[14px] text-[#75686d] min-[1100px]:text-[12px]',
            // The compact menu stays until 1100px, so the brand name is never cut.
            'min-[1100px]:static min-[1100px]:z-auto min-[1100px]:flex min-[1100px]:flex-row min-[1100px]:items-center min-[1100px]:gap-4 min-[1100px]:border-0 min-[1100px]:bg-transparent min-[1100px]:p-0 xl:gap-8',
            menuOpen ? 'flex' : 'hidden',
          )}
        >
          {links.map(({ id, label, href, current }) => (
            <a
              key={id}
              href={href ?? `${linkHrefBase}#${id}`}
              aria-current={current ? 'page' : undefined}
              onClick={() => setMenuOpen(false)}
              className={cn(
                'whitespace-nowrap hover:text-wine',
                current && 'text-wine underline underline-offset-8',
              )}
            >
              {label}
            </a>
          ))}
          <Button
            variant="nav"
            className="whitespace-nowrap md:px-3.5 lg:px-5"
            onClick={onCtaClick}
          >
            {ctaLabel}
          </Button>
        </nav>
      </Container>
    </header>
  );
}
