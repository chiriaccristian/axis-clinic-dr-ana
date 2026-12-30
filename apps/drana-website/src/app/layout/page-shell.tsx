import { ReactNode } from 'react';
import { Container, SiteFooter, SiteHeader, TopBar } from '@org/ui';
import {
  brand,
  surgicalBrand,
  footer,
  NavKey,
  navLinks,
  whatsappHref,
} from '../../content/site-content';
import { ContactAudience, trackContact } from '../google-tags';
import { useAnchorOnLoad, useBackToTopHref } from './use-anchor-on-load';

const DEFAULT_WHATSAPP_MESSAGE =
  'Bună ziua! Aș dori să programez o consultație.';

/**
 * Opens WhatsApp with a prepared message. The click is measured for its
 * audience: a collaboration (`partner`) is never reported as a booking.
 */
export function openWhatsApp(
  message: string = DEFAULT_WHATSAPP_MESSAGE,
  audience: ContactAudience = 'general',
) {
  const href = whatsappHref(message);
  trackContact(audience, 'whatsapp', () => {
    window.location.href = href;
  });
}

/** Audience of the header button on each part of the site. */
function headerAudience(current?: NavKey): ContactAudience {
  switch (current) {
    case 'aesthetics':
      return 'aesthetics';
    case 'surgery':
      return 'surgery';
    case 'collaborations':
      return 'partner';
    default:
      return 'general';
  }
}

const socialLinkClass =
  'inline-flex items-center text-rose transition-opacity hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose';

function SocialLinks() {
  return (
    <>
      <a
        href={brand.instagram}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Vezi ${brand.fullName} pe Instagram`}
        className={socialLinkClass}
      >
        <svg
          aria-hidden="true"
          className="h-7 w-7 text-topbar md:h-6 md:w-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
        >
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      </a>
      <a
        href={brand.facebook}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Vezi ${brand.fullName} pe Facebook`}
        className={`ml-3 ${socialLinkClass}`}
      >
        <svg
          aria-hidden="true"
          className="h-7 w-7 text-topbar md:h-6 md:w-6"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M13.5 21v-8h2.75l.42-3h-3.17V8.08c0-.87.24-1.46 1.5-1.46h1.8V3.94c-.31-.04-1.38-.14-2.63-.14-2.6 0-4.38 1.59-4.38 4.51V10H7v3h2.79v8h3.71Z" />
        </svg>
      </a>
    </>
  );
}

export interface PageShellProps {
  /** Navigation entry of the page being viewed. */
  current?: NavKey;
  /** Message prefilled when the header button opens WhatsApp. */
  whatsappMessage?: string;
  /** Header button text; defaults to the label used across the site. */
  ctaLabel?: string;
  children: ReactNode;
}

/** Top bar, header and main area shared by every page of the site. */
export function PageShell({
  current,
  whatsappMessage,
  ctaLabel = 'Contactează-mă',
  children,
}: PageShellProps) {
  useAnchorOnLoad();
  // Collaborations are surgical: they share the surgery identity.
  const surgery = current === 'surgery' || current === 'collaborations';
  const identity = surgery ? surgicalBrand : brand;

  return (
    <div className="overflow-hidden">
      <TopBar
        left={
          <>
            <span className="block md:inline">{identity.name}</span>{' '}
            <span className="block md:inline">
              {identity.subtitle} · {brand.city}
            </span>
          </>
        }
        right={<SocialLinks />}
      />
      <SiteHeader
        logoSrc={identity.logoSrc}
        name={identity.name}
        subtitle={identity.subtitle}
        nameClassName={surgery ? 'text-slate' : undefined}
        subtitleClassName={surgery ? 'text-slate-muted' : undefined}
        links={navLinks.map((link) => ({
          ...link,
          current: link.id === current,
        }))}
        ctaLabel={ctaLabel}
        onCtaClick={() =>
          openWhatsApp(whatsappMessage, headerAudience(current))
        }
        homeHref="/"
      />
      <main id="top">{children}</main>
    </div>
  );
}

/** Site footer on its own band, for pages that do not end with the contact section. */
export function PageFooter() {
  const backToTopHref = useBackToTopHref();
  return (
    <div className="bg-ivory">
      <Container>
        <SiteFooter
          copyright={footer.copyright}
          backToTopLabel={footer.backToTopLabel}
          backToTopHref={backToTopHref}
          instagramHref={brand.instagram}
          facebookHref={brand.facebook}
          legalName={footer.legalName}
          vatId={footer.vatId}
          location={footer.location}
        />
      </Container>
    </div>
  );
}
