import { ReactNode } from 'react';
import { Container, cn } from '@org/ui';
import {
  brand,
  collaborationsPage,
  contactPage,
  phoneHref,
} from '../../content/site-content';
import { ContactAudience, trackContact, trackEvent } from '../google-tags';
import {
  PageFooter,
  PageShell,
  openWhatsApp,
  pageInstagramAccounts,
} from '../layout/page-shell';
import {
  Kicker,
  editorialTones,
  sectionTitle,
  textLinkClass,
} from '../sections/editorial-blocks';
import { buttonBase, buttonStyles, focusRing } from '../sections/page-action';

const emailHref = `mailto:${brand.email}`;
const aestheticsTone = editorialTones.aesthetics;

/** Colour family of a contact card; one structure for the three directions. */
type CardTone = 'beige' | 'slate' | 'neutral';

const cardTones: Record<
  CardTone,
  {
    box: string;
    title: string;
    text: string;
    kicker: string;
    line: string;
    button: string;
    link: string;
  }
> = {
  beige: {
    box: 'bg-beige',
    title: 'text-wine',
    text: 'text-[#58494f]',
    kicker: 'text-muted',
    line: 'border-[#d9c9bb]',
    button: buttonStyles.wine,
    link: 'text-wine focus-visible:outline-wine',
  },
  slate: {
    box: 'bg-slate-soft',
    title: 'text-[#2c3743]',
    text: 'text-slate-text',
    kicker: 'text-slate-muted',
    line: 'border-[#c3cdd7]',
    button:
      'border border-slate bg-slate text-white hover:border-[#2c3743] hover:bg-[#2c3743] focus-visible:outline-slate',
    link: 'text-slate focus-visible:outline-slate',
  },
  neutral: {
    box: 'border border-line bg-white',
    title: 'text-ink',
    text: 'text-[#58494f]',
    kicker: 'text-muted',
    line: 'border-line',
    button: buttonStyles.wine,
    link: 'text-wine focus-visible:outline-wine',
  },
};

interface ContactCardProps {
  tone: CardTone;
  eyebrow: string;
  title: string;
  text: string;
  detailLabel: string;
  details: ReactNode;
  cta: string;
  ctaLabel: string;
  onCta: () => void;
}

/** One contact direction: text, a details block and a WhatsApp button at the bottom. */
function ContactCard({
  tone,
  eyebrow,
  title,
  text,
  detailLabel,
  details,
  cta,
  ctaLabel,
  onCta,
}: ContactCardProps) {
  const t = cardTones[tone];

  return (
    <article className={cn('flex flex-col px-6 py-7 sm:px-8', t.box)}>
      <Kicker tone={t.kicker}>{eyebrow}</Kicker>
      <h2
        className={cn(
          'm-0 font-serif text-[26px] leading-[1.12] font-normal tracking-[-0.01em] md:text-[28px]',
          t.title,
        )}
      >
        {title}
      </h2>
      <p className={cn('m-0 mt-3 text-[15px] leading-[1.65]', t.text)}>
        {text}
      </p>
      <div
        className={cn(
          'mt-5 border-t pt-4 text-[15px] leading-[1.6]',
          t.line,
          t.text,
        )}
      >
        <h3
          className={cn(
            'm-0 mb-1 text-[12px] font-semibold tracking-[0.08em] uppercase',
            t.kicker,
          )}
        >
          {detailLabel}
        </h3>
        {details}
      </div>
      {/* mt-auto keeps the three buttons on one line; pt-6 keeps a gap above. */}
      <div className="mt-auto pt-6">
        <button
          type="button"
          aria-label={ctaLabel}
          className={cn(buttonBase, 'w-full', t.button)}
          onClick={onCta}
        >
          {cta}
        </button>
      </div>
    </article>
  );
}

/** Opens WhatsApp; the event carries no hint of the medical direction. */
function whatsapp(message: string, audience: ContactAudience) {
  trackEvent(
    audience === 'partner'
      ? 'contact_professional_click'
      : 'contact_whatsapp_click',
    { method: 'whatsapp' },
  );
  openWhatsApp(message, audience);
}

/** Phone link click; a partner's call is not counted as a booking. */
function trackPhone(audience: ContactAudience) {
  return () => {
    trackEvent('contact_phone_click', { method: 'phone' });
    trackContact(audience, 'phone');
  };
}

function trackEmail(audience: ContactAudience) {
  return () => {
    trackEvent('contact_email_click', { method: 'email' });
    trackContact(audience, 'email');
  };
}

const contactLink = cn(
  'underline underline-offset-4 hover:no-underline',
  focusRing,
);

export function ContactPage() {
  const { hero, aesthetics, surgery, professional, general, steps } =
    contactPage;

  return (
    <PageShell
      current="contact"
      ctaLabel={contactPage.headerCta}
      whatsappMessage={aesthetics.whatsapp}
    >
      {/* Hero: title, then the phone and WhatsApp; the three cards follow. */}
      <section className="bg-ivory pt-10 pb-8 md:pt-14 md:pb-10">
        <Container>
          <Kicker tone={aestheticsTone.kicker}>{hero.eyebrow}</Kicker>
          <h1 className="m-0 font-serif text-[38px] leading-[1.05] font-normal tracking-[-0.03em] text-ink md:text-[54px]">
            {hero.title}
          </h1>
          <p className="m-0 mt-3 font-serif text-[24px] leading-[1.3] text-wine italic md:text-[28px]">
            {hero.tagline}
          </p>
          <p className="m-0 mt-4 max-w-[64ch] text-[16px] leading-[1.7] text-[#58494f]">
            {hero.intro}
          </p>
          {/* Direct contact right under the title, before the three cards. */}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <a
              href={phoneHref()}
              className={cn(buttonBase, buttonStyles.wine)}
              onClick={trackPhone('general')}
            >
              {hero.call}&nbsp;·&nbsp;
              <span className="whitespace-nowrap">{brand.phone}</span>
            </a>
            <button
              type="button"
              className={cn(buttonBase, buttonStyles.wineOutline)}
              onClick={() => whatsapp(hero.whatsapp, 'general')}
            >
              {hero.write}
            </button>
          </div>
        </Container>
      </section>

      {/* Three contact directions, in this order on phones too. */}
      <section
        aria-label="Direcții de contact"
        className="bg-ivory pb-12 md:pb-16"
      >
        <Container className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <ContactCard
            tone="beige"
            eyebrow={aesthetics.eyebrow}
            title={aesthetics.title}
            text={aesthetics.text}
            detailLabel={aesthetics.locationLabel}
            details={
              <address className="not-italic">
                <strong className="block font-serif text-[19px] font-normal text-wine">
                  {brand.addressName}
                </strong>
                {brand.address}, {brand.city}
                <br />
                <a
                  href={brand.mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    textLinkClass('aesthetics'),
                    'mt-1 font-semibold',
                  )}
                  onClick={() =>
                    trackEvent('contact_location_click', { method: 'maps' })
                  }
                >
                  {aesthetics.mapLabel}&nbsp;<span aria-hidden="true">→</span>
                  <span className="sr-only">
                    {' '}
                    (se deschide într-o filă nouă)
                  </span>
                </a>
              </address>
            }
            cta={aesthetics.cta}
            ctaLabel={`${aesthetics.cta} de estetică facială pe WhatsApp`}
            onCta={() => whatsapp(aesthetics.whatsapp, 'aesthetics')}
          />
          <ContactCard
            tone="slate"
            eyebrow={surgery.eyebrow}
            title={surgery.title}
            text={surgery.text}
            detailLabel={surgery.locationLabel}
            details={
              <>
                <p className="m-0 font-serif text-[19px] text-[#2c3743]">
                  {surgery.location}
                </p>
                <p className="m-0 mt-1">{surgery.locationNote}</p>
              </>
            }
            cta={surgery.cta}
            ctaLabel={`${surgery.cta} de chirurgie orală și maxilo-facială pe WhatsApp`}
            onCta={() => whatsapp(surgery.whatsapp, 'surgery')}
          />
          <ContactCard
            tone="neutral"
            eyebrow={professional.eyebrow}
            title={professional.title}
            text={professional.text}
            detailLabel={professional.contactLabel}
            details={
              <>
                <a
                  href={emailHref}
                  className={cn(contactLink, 'break-all text-wine')}
                  onClick={trackEmail('partner')}
                >
                  {brand.email}
                </a>
                <br />
                <a
                  href={phoneHref()}
                  className={cn(contactLink, 'whitespace-nowrap text-wine')}
                  onClick={trackPhone('partner')}
                >
                  {brand.phone}
                </a>
                <p className="m-0 mt-3 text-[13px] leading-[1.5] text-muted">
                  {professional.note}
                </p>
                <a
                  href={collaborationsPage.moreLink.href}
                  className={cn(contactLink, 'mt-2 inline-block text-wine')}
                >
                  {collaborationsPage.moreLink.label}&nbsp;
                  <span aria-hidden="true">→</span>
                </a>
              </>
            }
            cta={professional.cta}
            ctaLabel={`${professional.cta} medicală pe WhatsApp`}
            onCta={() => whatsapp(professional.whatsapp, 'partner')}
          />
        </Container>
      </section>

      {/* General contact details. */}
      <section
        aria-labelledby="contact-general-title"
        className="bg-ivory pb-12 md:pb-16"
      >
        <Container className="border-t border-line pt-10 md:pt-12">
          <h2 id="contact-general-title" className={sectionTitle('aesthetics')}>
            {general.title}
          </h2>
          <p className="m-0 mt-3 text-[16px] leading-[1.7] text-[#58494f]">
            {general.text}
          </p>
          <dl className="m-0 mt-6 grid gap-x-10 md:grid-cols-3">
            <div className="border-t border-line py-5">
              <dt className="font-serif text-[21px] text-wine">
                {general.phoneLabel}
              </dt>
              <dd className="m-0 mt-1.5 text-[16px]">
                <a
                  href={phoneHref()}
                  className={cn(contactLink, 'whitespace-nowrap text-ink')}
                  onClick={trackPhone('general')}
                >
                  {brand.phone}
                </a>
              </dd>
            </div>
            <div className="border-t border-line py-5">
              <dt className="font-serif text-[21px] text-wine">
                {general.emailLabel}
              </dt>
              <dd className="m-0 mt-1.5 text-[16px]">
                <a
                  href={emailHref}
                  className={cn(contactLink, 'break-all text-ink')}
                  onClick={trackEmail('general')}
                >
                  {brand.email}
                </a>
              </dd>
            </div>
            <div className="border-t border-line py-5">
              <dt className="font-serif text-[21px] text-wine">
                {general.scheduleLabel}
              </dt>
              <dd className="m-0 mt-1.5 text-[16px] text-[#58494f]">
                {general.schedule}
              </dd>
            </div>
          </dl>
          <p className="m-0 mt-1 flex flex-wrap items-center gap-x-5 text-[14px] text-muted">
            <span>{general.socialLabel}:</span>
            {pageInstagramAccounts('contact').map((account) => (
              <a
                key={account.href}
                href={account.href}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  contactLink,
                  'inline-flex min-h-[44px] items-center text-wine',
                )}
              >
                Instagram · {account.label}
              </a>
            ))}
            <a
              href={brand.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                contactLink,
                'inline-flex min-h-[44px] items-center text-wine',
              )}
            >
              Facebook
            </a>
          </p>
        </Container>
      </section>

      {/* How booking works, three short steps. */}
      <section
        aria-labelledby="contact-steps-title"
        className="bg-ivory pb-12 md:pb-14"
      >
        <Container className="border-t border-line pt-10 md:pt-12">
          <h2 id="contact-steps-title" className={sectionTitle('aesthetics')}>
            {steps.title}
          </h2>
          <ol className="m-0 mt-6 grid list-none gap-x-10 p-0 md:grid-cols-3">
            {steps.items.map((step, index) => (
              <li key={step.title} className="border-t border-line py-5">
                <span
                  aria-hidden="true"
                  className="font-serif text-[20px] text-muted"
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="m-0 mt-1 font-serif text-[22px] leading-[1.25] font-normal text-wine">
                  {step.title}
                </h3>
                <p className="m-0 mt-1.5 text-[15px] leading-[1.6] text-[#58494f]">
                  {step.text}
                </p>
              </li>
            ))}
          </ol>
          <p className="m-0 mt-4 max-w-[80ch] text-[14px] leading-[1.6] text-[#58494f]">
            {steps.note}
          </p>
          <p className="m-0 mt-2 max-w-[80ch] text-[13px] leading-[1.6] text-muted">
            {steps.emergency}
          </p>
        </Container>
      </section>
      <PageFooter />
    </PageShell>
  );
}
