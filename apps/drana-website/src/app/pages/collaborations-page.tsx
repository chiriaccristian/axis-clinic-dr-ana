import { Container, cn } from '@org/ui';
import {
  brand,
  collaborationsPage,
  doctor,
  paths,
  phoneHref,
  surgeryHub,
  surgeryServicePath,
} from '../../content/site-content';
import { trackContact, trackEvent } from '../google-tags';
import { PageFooter, PageShell, openWhatsApp } from '../layout/page-shell';
import {
  Kicker,
  editorialTones,
  sectionTitle,
  textLinkClass,
} from '../sections/editorial-blocks';
import { buttonBase, focusRing } from '../sections/page-action';
import { Breadcrumbs } from '../sections/surgery-blocks';

const ink = editorialTones.surgery.heading;
const kickerTone = editorialTones.surgery.kicker;
const surgeryTitle = sectionTitle('surgery');
const textLink = textLinkClass('surgery');

const buttons = {
  solid:
    'border border-slate bg-slate text-white hover:border-[#2c3743] hover:bg-[#2c3743] focus-visible:outline-slate',
  outline:
    'border border-slate bg-transparent text-slate hover:bg-white/50 focus-visible:outline-slate',
} as const;

/** WhatsApp with the partner message; never counted as a booking. */
function proposeCollaboration(section: string) {
  trackEvent('omf_collaboration_click', { section, method: 'whatsapp' });
  openWhatsApp(collaborationsPage.whatsapp, 'partner');
}

/** Page for dentists and clinics (/colaborari-medicale). */
export function CollaborationsPage() {
  const { hero, services, about } = collaborationsPage;
  const { collaboration } = surgeryHub;

  return (
    <PageShell
      current="collaborations"
      ctaLabel={collaborationsPage.headerCta}
      whatsappMessage={collaborationsPage.whatsapp}
    >
      {/* Hero with the professional contact first, so it shows on phones
          before the longer descriptions. */}
      <section className={cn('bg-slate-soft py-10 md:py-14', ink)}>
        <Container className="grid gap-8 md:grid-cols-[1.2fr_0.8fr] md:items-end md:gap-14">
          <div>
            <Breadcrumbs
              crumbs={[
                { label: 'Acasă', href: paths.home },
                { label: 'Colaborări medicale' },
              ]}
            />
            <Kicker tone={kickerTone}>{hero.eyebrow}</Kicker>
            <h1 className="m-0 font-serif text-[34px] leading-[1.08] font-normal tracking-[-0.03em] md:text-[50px]">
              {hero.title} <em>{hero.titleEm}</em>
            </h1>
            <p className="m-0 mt-5 max-w-[62ch] text-[16px] leading-[1.7] text-slate-text md:text-[17px]">
              {hero.intro}
            </p>
          </div>
          <div className="border-t border-[#c3cdd7] pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-8">
            <div className="flex flex-col gap-3">
              <button
                type="button"
                className={cn(buttonBase, buttons.solid)}
                onClick={() => proposeCollaboration('hero')}
              >
                {hero.primary} pe WhatsApp
              </button>
              <a
                href={`mailto:${brand.email}`}
                className={cn(buttonBase, buttons.outline)}
                onClick={() => {
                  trackEvent('omf_email_click', { section: 'collaborations' });
                  trackContact('partner', 'email');
                }}
              >
                {hero.email}
              </a>
            </div>
            <dl className="m-0 mt-5 grid gap-3 text-[15px]">
              <div>
                <dt className="text-[13px] text-slate-muted">E-mail</dt>
                <dd className="m-0">{brand.email}</dd>
              </div>
              <div>
                <dt className="text-[13px] text-slate-muted">
                  {hero.phoneLabel}
                </dt>
                <dd className="m-0">
                  <a
                    href={phoneHref()}
                    className={cn(
                      'whitespace-nowrap text-slate underline underline-offset-4 hover:no-underline focus-visible:outline-slate',
                      focusRing,
                    )}
                    onClick={() => trackContact('partner', 'phone')}
                  >
                    {brand.phone}
                  </a>
                </dd>
              </div>
            </dl>
            <p className="m-0 mt-4 text-[13px] leading-[1.6] text-slate-muted">
              {collaborationsPage.privacyNote}
            </p>
          </div>
        </Container>
      </section>

      {/* How the collaboration works: the confirmed benefits, and the models
          only once Dr. Ana confirms them. */}
      <section
        aria-labelledby="collaborations-how-title"
        className={cn('bg-ivory py-12 md:py-16', ink)}
      >
        <Container className="grid gap-8 md:grid-cols-2 md:gap-14">
          <div>
            <h2 id="collaborations-how-title" className={surgeryTitle}>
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

      {/* The three surgery services, each with its own page. */}
      <section
        aria-labelledby="collaborations-services-title"
        className={cn('bg-slate-pale py-12 md:py-16', ink)}
      >
        <Container>
          <h2 id="collaborations-services-title" className={surgeryTitle}>
            {services.title}
          </h2>
          <p className="m-0 mt-3 text-[16px] leading-[1.7] text-slate-text">
            {services.intro}
          </p>
          <ul className="m-0 mt-6 grid list-none gap-4 p-0 md:grid-cols-3">
            {surgeryHub.services.cards.map((card) => (
              <li key={card.slug} className="border-t border-slate-line pt-4">
                <h3 className="m-0 font-serif text-[22px] font-normal">
                  {card.title}
                </h3>
                <ul className="m-0 mt-2 list-disc pl-5 text-[15px] leading-[1.7] text-slate-text">
                  {card.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <a
                  href={surgeryServicePath(card.slug)}
                  className={cn(textLink, 'mt-2 inline-block font-semibold')}
                  aria-label={`${services.cta}: ${card.title}`}
                >
                  {services.cta}&nbsp;<span aria-hidden="true">→</span>
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* Short note on the doctor, with a link to the about page. */}
      <section
        aria-labelledby="collaborations-about-title"
        className={cn('bg-ivory py-12 md:py-16', ink)}
      >
        <Container className="grid gap-6 md:grid-cols-[0.8fr_1.2fr] md:gap-14">
          <h2 id="collaborations-about-title" className={surgeryTitle}>
            {about.title}
          </h2>
          <div>
            <p className="m-0 font-serif text-[22px] text-slate">
              {doctor.fullName}
            </p>
            <p className="m-0 mt-1 text-[15px] text-slate-muted">
              {doctor.title}
            </p>
            <p className="m-0 mt-4 text-[16px] leading-[1.7] text-slate-text">
              {about.text}
            </p>
            <a
              href={about.link.href}
              className={cn(textLink, 'mt-3 inline-block font-semibold')}
            >
              {about.link.label}&nbsp;<span aria-hidden="true">→</span>
            </a>
            <div className="mt-8">
              <button
                type="button"
                className={cn(buttonBase, buttons.solid)}
                onClick={() => proposeCollaboration('closing')}
              >
                {hero.primary}
              </button>
            </div>
          </div>
        </Container>
      </section>
      <PageFooter current="collaborations" />
    </PageShell>
  );
}
