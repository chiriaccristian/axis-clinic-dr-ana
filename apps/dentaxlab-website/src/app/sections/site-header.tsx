import { navigation } from '../../content/site-content';
import { Logo } from '../components/logo';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-10 border-b border-edge bg-carbon/90 backdrop-blur-md">
      <div className="flex min-h-16 items-center gap-6 px-[max(5vw,16px)]">
        <a
          href="#top"
          className="no-underline"
          aria-label="DentaXLab, începutul paginii"
        >
          <Logo />
        </a>
        <nav
          aria-label="Secțiuni"
          className="ml-auto hidden gap-5.5 text-[15px] md:flex"
        >
          {navigation.links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-muted no-underline hover:text-ink"
            >
              {link.label}
            </a>
          ))}
        </nav>
        <a
          href={navigation.cta.href}
          className="button ml-auto min-h-10.5 bg-teal px-4 text-[15px] text-on-teal md:ml-0"
        >
          {navigation.cta.label}
        </a>
      </div>
    </header>
  );
}
