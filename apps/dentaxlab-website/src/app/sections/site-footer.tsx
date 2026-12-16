import { site } from '../../content/site-content';
import { Logo } from '../components/logo';

export function SiteFooter() {
  return (
    <footer className="flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-edge px-[max(5vw,16px)] py-7 text-sm text-muted">
      <Logo className="text-lg text-ink" />
      <span>{site.tagline}</span>
      <span className="ml-auto">{new URL(site.url).hostname}</span>
    </footer>
  );
}
