import { ReactNode } from 'react';
import { Container, cn } from '@org/ui';
import {
  brand,
  doctor,
  paths,
  portraits,
  surgery,
  surgeryCollaborationId,
  surgeryHub,
  surgeryServicePath,
} from '../../content/site-content';
import {
  SurgeryEvent,
  trackBookingConversion,
  trackEvent,
} from '../google-tags';
import { PageFooter, PageShell, openWhatsApp } from '../layout/page-shell';
import { DoctorPhoto } from '../sections/doctor-photo';
import { buttonBase, focusRing } from '../sections/page-action';
import { Breadcrumbs } from '../sections/surgery-blocks';

const ink = 'text-[#2c3743]';

const sectionTitle = cn(
  'm-0 font-serif text-[32px] leading-[1.08] font-normal tracking-[-0.02em] md:text-[42px]',
  ink,
);

const surgeryButtons = {
  solid:
    'border border-slate bg-slate text-white hover:border-[#2c3743] hover:bg-[#2c3743] focus-visible:outline-slate',
  outline:
    'border border-slate bg-transparent text-slate hover:bg-white/50 focus-visible:outline-slate',
  cream:
    'border border-ivory bg-ivory text-slate hover:bg-white focus-visible:outline-ivory',
  creamOutline:
    'border border-ivory bg-transparent text-ivory hover:bg-white/10 focus-visible:outline-ivory',
} as const;

const textLink = cn(
  'inline-flex min-h-[44px] items-center self-start text-[14px] text-slate underline-offset-4 hover:underline focus-visible:outline-slate',
  focusRing,
);

function Kicker({
  children,
  tone = 'text-slate-muted',
}: {
  children: ReactNode;
  /** Text colour class (cn does not merge conflicting classes). */
  tone?: string;
}) {
  return (
    <p className={cn('m-0 mb-3 text-[11px] tracking-[0.17em] uppercase', tone)}>
      {children}
    </p>
  );
}

/** Patient booking: WhatsApp with the surgery message, measured per section. */
function bookConsultation(section: string) {
  trackEvent('omf_consultation_click', { section, method: 'whatsapp' });
  trackEvent('omf_whatsapp_click', { section, audience: 'patient' });
  openWhatsApp(surgery.whatsappMessage);
}

/** Dentists and clinics: WhatsApp with the collaboration message. */
function discussCollaboration(section: string) {
  trackEvent('omf_collaboration_click', { section, method: 'whatsapp' });
  trackEvent('omf_whatsapp_click', { section, audience: 'partner' });
  openWhatsApp(surgeryHub.collaboration.whatsapp);
}

function track(name: SurgeryEvent, params: Record<string, string>) {
  return () => trackEvent(name, params);
}

/** Hub of the oral and maxillofacial surgery line (/chirurgie-maxilo-faciala). */
export function SurgeryPage() {
  const { hero, services, needs, collaboration, steps, faq, closing } =
    surgeryHub;
  const collaborationHref = `${paths.surgery}#${surgeryCollaborationId}`;

  return (
    <PageShell
      current="surgery"
      ctaLabel={surgeryHub.headerCta}
      whatsappMessage={surgery.whatsappMessage}
    >
      {/* Hero */}
      <section className={cn('bg-slate-soft py-10 md:py-14', ink)}>
        <Container className="grid items-end gap-8 md:grid-cols-[1.25fr_0.75fr] md:gap-14">
          <div>
            <Breadcrumbs
              crumbs={[
                { label: 'Acasă', href: paths.home },
                { label: 'Chirurgie maxilo-facială' },
              ]}
            />
            <Kicker>{hero.eyebrow}</Kicker>
            <h1 className="m-0 font-serif text-[38px] leading-[1.05] font-normal tracking-[-0.03em] md:text-[54px]">
              {hero.title} <em>{hero.titleEm}</em>
            </h1>
            <p className="m-0 mt-5 max-w-[60ch] text-[16px] leading-[1.7] text-slate-text md:text-[17px]">
              {hero.intro}
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                className={cn(buttonBase, surgeryButtons.solid)}
                onClick={() => bookConsultation('hero')}
              >
                {hero.primary}
              </button>
              <a
                href={collaborationHref}
                className={cn(buttonBase, surgeryButtons.outline)}
                onClick={track('omf_collaboration_click', {
                  section: 'hero',
                  method: 'anchor',
                })}
              >
                {hero.secondary}
              </a>
            </div>
          </div>
          <ul className="m-0 grid list-none gap-2.5 p-0 text-[14px] leading-[1.5] text-slate">
            {hero.facts.map((fact) => (
              <li key={fact} className="border-t border-[#c3cdd7] pt-2.5">
                {fact}
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* Services: the three existing categories and their pages. */}
      <section
        aria-labelledby="omf-services-title"
        className="bg-ivory py-12 md:py-16"
      >
        <Container>
          <h2 id="omf-services-title" className={sectionTitle}>
            {services.title}
          </h2>
          <p className="m-0 mt-3 text-[16px] leading-[1.7] text-slate-text">
            {services.intro}
          </p>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {services.cards.map((card) => (
              <article
                key={card.slug}
                className="flex flex-col gap-4 border border-slate-line bg-white p-7"
              >
                <h3 className="m-0 font-serif text-[25px] leading-[1.15] font-normal text-slate">
                  {card.title}
                </h3>
                <ul className="m-0 list-disc pl-5 text-[15px] leading-[1.7] text-slate-text">
                  {card.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <a
                  href={surgeryServicePath(card.slug)}
                  className={cn(textLink, 'mt-auto font-semibold')}
                  aria-label={`${services.cta}: ${card.title}`}
                  onClick={track('omf_service_details_click', {
                    service: card.slug,
                  })}
                >
                  {services.cta}&nbsp;<span aria-hidden="true">→</span>
                </a>
              </article>
            ))}
          </div>
        </Container>
      </section>

      {/* Patient needs, in plain words. */}
      <section
        aria-labelledby="omf-needs-title"
        className="bg-ivory pb-12 md:pb-16"
      >
        <Container className="border-t border-line pt-10 md:pt-14">
          <Kicker>{needs.eyebrow}</Kicker>
          <h2 id="omf-needs-title" className={sectionTitle}>
            {needs.title}
          </h2>
          <ul className="m-0 mt-6 grid list-none gap-x-10 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {needs.items.map((item) => (
              <li key={item.title} className="border-t border-slate-line py-5">
                <h3
                  className={cn(
                    'm-0 font-serif text-[21px] leading-[1.25] font-normal',
                    ink,
                  )}
                >
                  {item.title}
                </h3>
                <p className="m-0 mt-1.5 text-[15px] leading-[1.6] text-slate-text">
                  {item.text}
                </p>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className={cn(
              textLink,
              'mt-3 cursor-pointer border-0 bg-transparent p-0 font-semibold',
            )}
            onClick={() => bookConsultation('needs')}
          >
            {needs.cta}&nbsp;<span aria-hidden="true">→</span>
          </button>
        </Container>
      </section>

      {/* The doctor, in short (the about page has the full story). */}
      <section
        aria-labelledby="omf-doctor-title"
        className="bg-ivory pb-12 md:pb-16"
      >
        <Container className="grid items-center gap-8 md:grid-cols-[0.36fr_0.64fr] md:gap-14">
          <div className="mx-auto aspect-[2/3] w-full max-w-[360px] bg-slate-pale md:max-w-none">
            <DoctorPhoto
              image={portraits.doctor}
              sizes="(max-width: 800px) 100vw, 36vw"
            />
          </div>
          <div>
            <Kicker>{surgeryHub.doctor.eyebrow}</Kicker>
            <h2 id="omf-doctor-title" className={sectionTitle}>
              {doctor.fullName}
            </h2>
            <p className="m-0 mt-2 text-[15px] text-slate-muted">
              {surgeryHub.doctor.subtitle}
            </p>
            {surgeryHub.doctor.paragraphs.map((paragraph) => (
              <p
                key={paragraph}
                className="m-0 mt-4 max-w-[60ch] text-[16px] leading-[1.7] text-slate-text"
              >
                {paragraph}
              </p>
            ))}
            <a
              href={surgeryHub.doctor.link.href}
              className={cn(textLink, 'mt-3 font-semibold')}
            >
              {surgeryHub.doctor.link.label}&nbsp;
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </Container>
      </section>

      {/* Collaborations with dentists and clinics. */}
      <section
        id={surgeryCollaborationId}
        aria-labelledby="omf-collaboration-title"
        className={cn('scroll-mt-6 bg-slate-soft py-12 md:py-16', ink)}
      >
        {/* Older links from the service pages point to #colaborare. */}
        <span
          id="colaborare"
          className="block scroll-mt-6"
          aria-hidden="true"
        />
        <Container className="grid gap-8 md:grid-cols-2 md:gap-14">
          <div>
            <Kicker>{collaboration.eyebrow}</Kicker>
            <h2 id="omf-collaboration-title" className={sectionTitle}>
              {collaboration.title}
            </h2>
            {collaboration.paragraphs.map((paragraph) => (
              <p
                key={paragraph}
                className="m-0 mt-4 text-[16px] leading-[1.7] text-slate-text"
              >
                {paragraph}
              </p>
            ))}
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                className={cn(buttonBase, surgeryButtons.solid)}
                onClick={() => discussCollaboration('collaboration')}
              >
                {collaboration.primary}
              </button>
              <a
                href={`mailto:${brand.email}`}
                className={cn(buttonBase, surgeryButtons.outline)}
                onClick={() => {
                  trackEvent('omf_email_click', { section: 'collaboration' });
                  trackBookingConversion('email');
                }}
              >
                {collaboration.secondary}
              </a>
            </div>
            <p className="m-0 mt-3 text-[14px] text-slate-muted">
              {brand.email}
            </p>
            <p className="m-0 mt-4 max-w-[52ch] text-[13px] leading-[1.6] text-slate-muted">
              {collaboration.note}
            </p>
          </div>
          <div>
            <h3 className="m-0 font-serif text-[22px] font-normal">
              {collaboration.benefitsTitle}
            </h3>
            <ul className="m-0 mt-3 list-none p-0">
              {collaboration.benefits.map((benefit) => (
                <li
                  key={benefit.title}
                  className="border-t border-slate-line py-4"
                >
                  <h4 className="m-0 text-[16px] font-semibold text-slate">
                    {benefit.title}
                  </h4>
                  <p className="m-0 mt-1 text-[15px] leading-[1.6] text-slate-text">
                    {benefit.text}
                  </p>
                </li>
              ))}
            </ul>
            {collaboration.modelsConfirmed ? (
              <>
                <h3 className="m-0 mt-6 font-serif text-[22px] font-normal">
                  {collaboration.modelsTitle}
                </h3>
                <ul className="m-0 mt-3 list-none p-0">
                  {collaboration.models.map((model) => (
                    <li
                      key={model.title}
                      className="border-t border-slate-line py-4"
                    >
                      <h4 className="m-0 text-[16px] font-semibold text-slate">
                        {model.title}
                      </h4>
                      <p className="m-0 mt-1 text-[15px] leading-[1.6] text-slate-text">
                        {model.text}
                      </p>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        </Container>
      </section>

      {/* From consultation to recovery, five numbered steps. */}
      <section
        aria-labelledby="omf-steps-title"
        className="bg-ivory py-12 md:py-16"
      >
        <Container className="grid gap-8 md:grid-cols-[0.8fr_1.2fr] md:gap-14">
          <h2 id="omf-steps-title" className={sectionTitle}>
            {steps.title}
          </h2>
          <ol className="m-0 list-none p-0">
            {steps.items.map((step, index) => (
              <li
                key={step.title}
                className="grid grid-cols-[44px_1fr] gap-x-3 border-t border-slate-line py-5 md:grid-cols-[56px_1fr]"
              >
                <span
                  aria-hidden="true"
                  className="font-serif text-[20px] leading-[1.3] text-slate-muted"
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3 className="m-0 text-[17px] font-semibold text-slate">
                    {step.title}
                  </h3>
                  <p className="m-0 mt-1.5 text-[15px] leading-[1.7] text-slate-text">
                    {step.text}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* FAQ: native details/summary, keyboard accessible without scripts. */}
      <section
        id="intrebari"
        aria-labelledby="omf-faq-title"
        className="bg-ivory pb-12 md:pb-16"
      >
        <Container className="grid gap-8 border-t border-line pt-10 md:grid-cols-[0.8fr_1.2fr] md:gap-14 md:pt-14">
          <div>
            <h2 id="omf-faq-title" className={sectionTitle}>
              {faq.title}
            </h2>
            <p className="m-0 mt-3 text-[16px] leading-[1.7] text-slate-text">
              {faq.intro}
            </p>
          </div>
          <div className="border-b border-slate-line">
            {faq.items.map((item) => (
              <details
                key={item.question}
                className="group border-t border-slate-line"
              >
                <summary
                  className={cn(
                    'flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 py-4 text-[16px] font-semibold text-slate [&::-webkit-details-marker]:hidden',
                    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate',
                  )}
                >
                  <h3 className="m-0 text-[16px] font-semibold">
                    {item.question}
                  </h3>
                  <span
                    aria-hidden="true"
                    className="shrink-0 text-[22px] leading-none font-normal text-slate-muted group-open:hidden"
                  >
                    +
                  </span>
                  <span
                    aria-hidden="true"
                    className="hidden shrink-0 text-[22px] leading-none font-normal text-slate-muted group-open:inline"
                  >
                    −
                  </span>
                </summary>
                <p className="m-0 pb-5 text-[15px] leading-[1.7] text-slate-text">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </Container>
      </section>

      {/* Closing call to action in dark blue-grey, capped like the other closing bands. */}
      <section aria-labelledby="omf-closing-title" className="bg-ivory">
        <div className="mx-auto bg-slate py-14 text-center text-ivory md:py-20 lg:w-[min(1180px,calc(100%-96px))]">
          <Container>
            <Kicker tone="text-slate-line">{closing.eyebrow}</Kicker>
            <h2
              id="omf-closing-title"
              className="m-0 font-serif text-[34px] leading-[1.08] font-normal tracking-[-0.02em] text-ivory md:text-[46px]"
            >
              {closing.title}
            </h2>
            <p className="mx-auto mt-4 max-w-[560px] text-[16px] leading-[1.7] text-slate-soft">
              {closing.text}
            </p>
            <div className="mx-auto mt-7 flex max-w-[420px] flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
              <button
                type="button"
                className={cn(buttonBase, surgeryButtons.cream)}
                onClick={() => bookConsultation('closing')}
              >
                {closing.primary}
              </button>
              <button
                type="button"
                className={cn(buttonBase, surgeryButtons.creamOutline)}
                onClick={() => discussCollaboration('closing')}
              >
                {closing.secondary}
              </button>
            </div>
            <p className="m-0 mt-7 font-serif text-[20px] text-slate-soft italic">
              {closing.place}
            </p>
          </Container>
        </div>
      </section>
      <PageFooter />
    </PageShell>
  );
}
