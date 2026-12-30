import { useEffect } from 'react';
import { Container, cn } from '@org/ui';
import {
  aesthetics,
  aestheticsProcedurePath,
  aestheticsProceduresId,
  brand,
  paths,
  portraits,
  priceFrom,
  procedures,
  testimonials,
} from '../content/site-content';
import { trackEvent } from './google-tags';
import { PageFooter, PageShell, openWhatsApp } from './layout/page-shell';
import { PromoSection } from './sections/promo-section';
import { DoctorPhoto } from './sections/doctor-photo';
import {
  ClosingBand,
  ConcernGrid,
  DoctorBlock,
  FaqAccordion,
  Kicker,
  NumberedSteps,
  editorialTones,
  sectionTitle,
  textLinkClass,
} from './sections/editorial-blocks';
import { buttonBase, buttonStyles } from './sections/page-action';
import { Breadcrumbs } from './sections/surgery-blocks';

const tone = editorialTones.aesthetics;
const titleClass = sectionTitle('aesthetics');
const textLink = textLinkClass('aesthetics');

/** Legacy anchor used by the procedure pages' back link. */
const LEGACY_PROCEDURES_ID = 'servicii';

/** Booking: WhatsApp with the aesthetics message, counted per section only. */
function book(section: string) {
  trackEvent('aesthetics_booking_click', { section, method: 'whatsapp' });
  openWhatsApp(aesthetics.whatsappMessage, 'aesthetics');
}

/** Facial aesthetics page (/estetica-faciala). */
export function ClinicDesign() {
  const { hero, concerns, doctor, steps, reviews, faq, location, closing } =
    aesthetics;
  const proceduresHref = `${paths.aesthetics}#${aestheticsProceduresId}`;

  // Coming back from a procedure page (#servicii) moves focus to the grid.
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash !== LEGACY_PROCEDURES_ID && hash !== aestheticsProceduresId) {
      return;
    }
    requestAnimationFrame(() =>
      document
        .getElementById(aestheticsProceduresId)
        ?.focus({ preventScroll: true }),
    );
  }, []);

  return (
    <PageShell
      current="aesthetics"
      ctaLabel={aesthetics.headerCta}
      whatsappMessage={aesthetics.whatsappMessage}
    >
      {/* Hero: text left, Dr. Ana with the syringe right (after the text on phones). */}
      <section className="bg-beige py-10 md:py-14">
        <Container className="grid items-center gap-8 md:grid-cols-[1.15fr_0.85fr] md:gap-14">
          <div>
            <Breadcrumbs
              tone="aesthetics"
              crumbs={[
                { label: 'Acasă', href: paths.home },
                { label: 'Estetică facială' },
              ]}
            />
            <Kicker tone={tone.kicker}>{hero.eyebrow}</Kicker>
            <h1 className="m-0 font-serif text-[38px] leading-[1.05] font-normal tracking-[-0.03em] text-ink md:text-[54px]">
              {hero.title}
            </h1>
            <p className="m-0 mt-3 font-serif text-[24px] leading-[1.3] text-wine italic md:text-[28px]">
              {hero.tagline}
            </p>
            <p className="m-0 mt-5 max-w-[60ch] text-[16px] leading-[1.7] text-[#58494f] md:text-[17px]">
              {hero.intro}
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                className={cn(buttonBase, buttonStyles.wine)}
                onClick={() => book('hero')}
              >
                {hero.primary}
              </button>
              <a
                href={proceduresHref}
                className={cn(buttonBase, buttonStyles.wineOutline)}
                onClick={() =>
                  trackEvent('aesthetics_procedures_click', { section: 'hero' })
                }
              >
                {hero.secondary}
              </a>
            </div>
            <p className="m-0 mt-7 border-t border-[#d9c9bb] pt-4 text-[14px] leading-[1.5] text-muted">
              <strong className="block font-serif text-[19px] font-normal text-wine">
                {hero.doctorName}
              </strong>
              {hero.doctorTitle}
            </p>
          </div>
          <div className="mx-auto aspect-[4/5] w-full max-w-[440px] bg-blush md:max-w-[420px]">
            <DoctorPhoto
              image={portraits.aestheticsHero}
              sizes="(max-width: 800px) 100vw, 40vw"
              priority
            />
          </div>
        </Container>
      </section>

      {/* Procedures and reference prices (prices come from `procedures`). */}
      <section
        id={aestheticsProceduresId}
        tabIndex={-1}
        aria-labelledby="aesthetics-procedures-title"
        className="scroll-mt-6 bg-ivory py-12 outline-none md:py-16"
      >
        <span
          id={LEGACY_PROCEDURES_ID}
          className="block scroll-mt-6"
          aria-hidden="true"
        />
        <Container>
          <Kicker tone={tone.kicker}>{aesthetics.procedures.eyebrow}</Kicker>
          <h2 id="aesthetics-procedures-title" className={titleClass}>
            {aesthetics.procedures.title}
          </h2>
          <p className={cn('m-0 mt-3 text-[16px] leading-[1.7]', tone.text)}>
            {aesthetics.procedures.intro}
          </p>
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {procedures.map((procedure) => {
              const card = aesthetics.procedures.cards[procedure.slug];
              const title = card?.title ?? procedure.title;
              const price = priceFrom(procedure);
              return (
                <article
                  key={procedure.slug}
                  className="flex flex-col gap-3 border border-line bg-white p-7"
                >
                  <h3 className="m-0 font-serif text-[25px] leading-[1.15] font-normal text-wine">
                    {title}
                  </h3>
                  <p
                    className={cn('m-0 text-[15px] leading-[1.65]', tone.text)}
                  >
                    {card?.description ?? procedure.description}
                  </p>
                  {price ? (
                    <p className="m-0 mt-auto border-t border-line pt-4 font-serif text-[22px] text-ink first-letter:uppercase">
                      {price}
                      {procedure.priceUnit ? (
                        <span className="ml-2 font-sans text-[14px] text-muted">
                          / {procedure.priceUnit}
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                  <a
                    href={aestheticsProcedurePath(procedure.slug)}
                    className={cn(
                      textLink,
                      'font-semibold',
                      price ? '' : 'mt-auto',
                    )}
                    aria-label={`${aesthetics.procedures.cta}: ${title}`}
                    onClick={() =>
                      trackEvent('aesthetics_procedure_details_click', {
                        section: 'procedures',
                      })
                    }
                  >
                    {aesthetics.procedures.cta}&nbsp;
                    <span aria-hidden="true">→</span>
                  </a>
                </article>
              );
            })}
          </div>
          <p className={cn('m-0 mt-6 text-[14px] leading-[1.6]', tone.muted)}>
            {aesthetics.procedures.note}
          </p>
        </Container>
      </section>

      {/* Current campaign, if any (aesthetics only, no pop-up). */}
      <PromoSection />

      <ConcernGrid
        tone="aesthetics"
        id="aesthetics-concerns-title"
        eyebrow={concerns.eyebrow}
        title={concerns.title}
        intro={concerns.intro}
        items={concerns.items}
        cta={concerns.cta}
        onCta={() => book('concerns')}
      />

      <DoctorBlock
        tone="aesthetics"
        id="aesthetics-doctor-title"
        eyebrow={doctor.eyebrow}
        title={doctor.title}
        name={hero.doctorName}
        subtitle={doctor.subtitle}
        paragraphs={doctor.paragraphs}
        link={doctor.link}
        image={portraits.aestheticsTreatment}
      />

      <NumberedSteps
        tone="aesthetics"
        id="aesthetics-steps-title"
        eyebrow={steps.eyebrow}
        title={steps.title}
        steps={steps.items}
      />

      {/* Reviews: hidden until their source and consent are confirmed. */}
      {reviews.confirmed ? (
        <section
          aria-labelledby="aesthetics-reviews-title"
          className="bg-ivory pb-12 md:pb-16"
        >
          <Container className="border-t border-line pt-10 md:pt-14">
            <Kicker tone={tone.kicker}>{reviews.eyebrow}</Kicker>
            <h2 id="aesthetics-reviews-title" className={titleClass}>
              {reviews.title}
            </h2>
            <ul className="m-0 mt-6 grid list-none gap-x-10 p-0 md:grid-cols-3">
              {testimonials.slice(0, reviews.max).map((review) => (
                <li key={review.quote} className="border-t border-line py-5">
                  <blockquote className="m-0 font-serif text-[19px] leading-[1.5] text-ink italic">
                    „{review.quote}”
                  </blockquote>
                  {review.author ? (
                    <p className={cn('m-0 mt-3 text-[13px]', tone.muted)}>
                      {review.author}
                      {review.source ? ` · ${review.source}` : ''}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </Container>
        </section>
      ) : null}

      <FaqAccordion
        tone="aesthetics"
        id="aesthetics-faq-title"
        title={faq.title}
        intro={faq.intro}
        items={faq.items}
      />

      {/* Location: only what a patient needs; the contact page has the rest. */}
      <section
        aria-labelledby="aesthetics-location-title"
        className="bg-ivory pb-12 md:pb-16"
      >
        <Container>
          <div className="grid gap-6 bg-beige px-6 py-8 sm:px-9 md:grid-cols-[1fr_auto] md:items-end md:py-10">
            <div>
              <Kicker tone={tone.kicker}>{location.eyebrow}</Kicker>
              <h2 id="aesthetics-location-title" className={titleClass}>
                {location.title}
              </h2>
              <address className="mt-4 text-[16px] leading-[1.6] text-ink not-italic">
                <strong className="block font-serif text-[21px] font-normal text-wine">
                  {brand.addressName}
                </strong>
                {brand.address}, {brand.city}
              </address>
              <p className={cn('m-0 mt-2 text-[14px]', tone.muted)}>
                {location.note}
              </p>
            </div>
            <a
              href={paths.contact}
              className={cn(textLink, 'font-semibold')}
              onClick={() =>
                trackEvent('aesthetics_contact_click', { section: 'location' })
              }
            >
              {location.cta}&nbsp;<span aria-hidden="true">→</span>
            </a>
          </div>
        </Container>
      </section>

      <ClosingBand
        tone="aesthetics"
        id="aesthetics-closing-title"
        eyebrow={closing.eyebrow}
        title={closing.title}
        text={closing.text}
        primary={{ label: closing.primary, onClick: () => book('closing') }}
        place={closing.place}
      />
      <PageFooter current="aesthetics" />
    </PageShell>
  );
}
