import { Container, cn } from '@org/ui';
import {
  brand,
  collaborationsPage,
  doctor,
  paths,
  portraits,
  surgery,
  surgeryCollaborationId,
  surgeryHub,
  surgeryServicePath,
  surgicalBrand,
} from '../../content/site-content';
import { SiteEvent, trackContact, trackEvent } from '../google-tags';
import { PageFooter, PageShell, openWhatsApp } from '../layout/page-shell';
import {
  ClosingBand,
  ConcernGrid,
  FaqAccordion,
  Kicker,
  NumberedSteps,
  editorialTones,
  sectionTitle,
  textLinkClass,
} from '../sections/editorial-blocks';
import { DoctorPhoto } from '../sections/doctor-photo';
import { buttonBase } from '../sections/page-action';
import { Breadcrumbs } from '../sections/surgery-blocks';

const ink = editorialTones.surgery.heading;
const surgeryTitle = sectionTitle('surgery');
const textLink = textLinkClass('surgery');
const kickerTone = editorialTones.surgery.kicker;

const surgeryButtons = {
  solid:
    'border border-slate bg-slate text-white hover:border-[#2c3743] hover:bg-[#2c3743] focus-visible:outline-slate',
  outline:
    'border border-slate bg-transparent text-slate hover:bg-white/50 focus-visible:outline-slate',
} as const;

/** Patient booking: WhatsApp with the surgery message, measured per section. */
function bookConsultation(section: string) {
  trackEvent('omf_consultation_click', { section, method: 'whatsapp' });
  trackEvent('omf_whatsapp_click', { section, audience: 'patient' });
  openWhatsApp(surgery.whatsappMessage, 'surgery');
}

/** Dentists and clinics: WhatsApp with the collaboration message. */
function discussCollaboration(section: string) {
  trackEvent('omf_collaboration_click', { section, method: 'whatsapp' });
  trackEvent('omf_whatsapp_click', { section, audience: 'partner' });
  openWhatsApp(surgeryHub.collaboration.whatsapp, 'partner');
}

function track(name: SiteEvent, params: Record<string, string>) {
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
      {/* Hero: text left, the doctor's surgery photo right; on phones the
          photo follows the text, as on the aesthetics page. */}
      <section className={cn('bg-slate-soft py-10 md:py-14', ink)}>
        <Container className="grid items-center gap-8 md:grid-cols-[1.15fr_0.85fr] md:gap-14">
          <div>
            <Breadcrumbs
              crumbs={[
                { label: 'Acasă', href: paths.home },
                { label: 'Chirurgie maxilo-facială' },
              ]}
            />
            <Kicker tone={kickerTone}>{hero.eyebrow}</Kicker>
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
            <ul className="m-0 mt-8 grid list-none gap-2.5 p-0 text-[14px] leading-[1.5] text-slate">
              {hero.facts.map((fact) => (
                <li key={fact} className="border-t border-[#c3cdd7] pt-2.5">
                  {fact}
                </li>
              ))}
            </ul>
            <div className="mt-7 border-t border-[#c3cdd7] pt-4 text-[14px] leading-[1.5] text-slate-muted">
              <strong className="block font-serif text-[19px] font-normal text-slate">
                {doctor.fullName}
              </strong>
              <span className="block">{surgeryHub.doctor.subtitle}</span>
              <a
                href={surgeryHub.doctor.link.href}
                className={cn(textLink, 'font-semibold')}
              >
                {surgeryHub.doctor.link.label}&nbsp;
                <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>
          <div className="mx-auto aspect-[2/3] w-full max-w-[380px] bg-slate-pale md:max-w-[420px]">
            <DoctorPhoto
              image={portraits.surgery}
              sizes="(max-width: 800px) 100vw, 40vw"
              priority
            />
          </div>
        </Container>
      </section>

      {/* Services: the three existing categories and their pages. */}
      <section
        aria-labelledby="omf-services-title"
        className="bg-ivory py-12 md:py-16"
      >
        <Container>
          <h2 id="omf-services-title" className={surgeryTitle}>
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
      <ConcernGrid
        tone="surgery"
        id="omf-needs-title"
        eyebrow={needs.eyebrow}
        title={needs.title}
        items={needs.items}
        cta={needs.cta}
        onCta={() => bookConsultation('needs')}
      />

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
            <Kicker tone={kickerTone}>{collaboration.eyebrow}</Kicker>
            <h2 id="omf-collaboration-title" className={surgeryTitle}>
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
                  trackContact('partner', 'email');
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
            <a
              href={collaborationsPage.moreLink.href}
              className={cn(textLink, 'font-semibold')}
            >
              {collaborationsPage.moreLink.label}&nbsp;
              <span aria-hidden="true">→</span>
            </a>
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
      <NumberedSteps
        tone="surgery"
        id="omf-steps-title"
        title={steps.title}
        steps={steps.items}
      />

      <FaqAccordion
        tone="surgery"
        id="omf-faq-title"
        title={faq.title}
        intro={faq.intro}
        items={faq.items}
      />

      <ClosingBand
        tone="surgery"
        id="omf-closing-title"
        eyebrow={closing.eyebrow}
        title={closing.title}
        text={closing.text}
        primary={{
          label: closing.primary,
          onClick: () => bookConsultation('closing'),
        }}
        secondary={{
          label: closing.secondary,
          onClick: () => discussCollaboration('closing'),
        }}
        link={{ label: closing.instagram, href: surgicalBrand.instagram }}
        place={closing.place}
      />
      <PageFooter current="surgery" />
    </PageShell>
  );
}
