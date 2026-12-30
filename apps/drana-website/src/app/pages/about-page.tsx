import { ReactNode } from 'react';
import { Container, cn } from '@org/ui';
import {
  DirectionTone,
  aboutCollaborationId,
  aboutPage,
  collaborationsPage,
  doctor,
  portraits,
} from '../../content/site-content';
import { PageFooter, PageShell } from '../layout/page-shell';
import { DoctorPhoto } from '../sections/doctor-photo';
import {
  Action,
  buttonBase,
  buttonStyles,
  focusRing,
} from '../sections/page-action';

const sectionTitle =
  'm-0 font-serif text-[32px] leading-[1.08] font-normal tracking-[-0.02em] md:text-[42px]';

function Kicker({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        'm-0 mb-3 text-[11px] tracking-[0.17em] text-muted uppercase',
        className,
      )}
    >
      {children}
    </p>
  );
}

const areaTones: Record<
  DirectionTone,
  { box: string; text: string; link: string }
> = {
  slate: {
    box: 'bg-slate-soft text-[#2c3743]',
    text: 'text-slate-text',
    link: 'text-slate focus-visible:outline-slate',
  },
  beige: {
    box: 'bg-beige text-ink',
    text: 'text-[#5d4b52]',
    link: 'text-wine focus-visible:outline-wine',
  },
  sage: {
    box: 'bg-sage text-ink',
    text: 'text-[#5d4b52]',
    link: 'text-ink focus-visible:outline-ink',
  },
};

export function AboutPage() {
  const { hero, experience, expertise, principles, collaboration, closing } =
    aboutPage;

  return (
    <PageShell
      current="about"
      ctaLabel={aboutPage.headerCta}
      whatsappMessage={aboutPage.bookingWhatsapp}
    >
      {/* Hero: doctor presentation. */}
      <section className="bg-ivory py-10 md:py-16">
        {/* Phones: name, then photo, then text; desktop: text left, photo right. */}
        <Container className="grid gap-x-14 gap-y-7 md:grid-cols-[1.1fr_0.9fr] md:grid-rows-[1fr_auto_auto_1fr] md:gap-y-0">
          <div className="md:row-start-2">
            <Kicker>{hero.eyebrow}</Kicker>
            <h1 className="m-0 font-serif text-[42px] leading-[1.04] font-normal tracking-[-0.03em] text-ink md:text-[58px]">
              {doctor.fullName}
            </h1>
            <p className="m-0 mt-3 text-[15px] text-muted md:text-[16px]">
              {hero.subtitle}
            </p>
          </div>
          <div className="mx-auto aspect-[2/3] w-full max-w-[420px] bg-blush md:col-start-2 md:row-span-4 md:row-start-1 md:max-w-none">
            <DoctorPhoto
              image={portraits.doctor}
              sizes="(max-width: 800px) 100vw, 45vw"
              priority
            />
          </div>
          <div className="md:row-start-3 md:mt-6">
            <p className="m-0 font-serif text-[22px] leading-[1.35] text-wine italic md:text-[26px]">
              {hero.tagline}
            </p>
            {hero.paragraphs.map((paragraph) => (
              <p
                key={paragraph}
                className="m-0 mt-4 max-w-[62ch] text-[16px] leading-[1.7] text-[#58494f]"
              >
                {paragraph}
              </p>
            ))}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Action
                link={hero.primary}
                className={cn(buttonBase, buttonStyles.wine)}
              />
              <Action
                link={hero.secondary}
                className={cn(buttonBase, buttonStyles.wineOutline)}
              />
            </div>
          </div>
        </Container>
      </section>

      {/* Training and experience: places only, no dates (not confirmed). */}
      <section
        aria-labelledby="about-experience-title"
        className="bg-ivory pt-4 pb-12 md:pb-16"
      >
        <Container className="grid gap-8 border-t border-line pt-10 md:grid-cols-[0.8fr_1.2fr] md:gap-14 md:pt-14">
          <div>
            <Kicker>{experience.eyebrow}</Kicker>
            <h2
              id="about-experience-title"
              className={cn(sectionTitle, 'text-ink')}
            >
              {experience.title}
            </h2>
            <p className="m-0 mt-4 text-[16px] leading-[1.7] text-muted">
              {experience.intro}
            </p>
          </div>
          <ul className="m-0 grid list-none gap-x-10 p-0 sm:grid-cols-2">
            {experience.items.map((item) => (
              <li key={item.place} className="border-t border-line py-5">
                <h3 className="m-0 font-serif text-[22px] leading-[1.2] font-normal text-wine">
                  {item.place}
                </h3>
                <p className="m-0 mt-1.5 text-[15px] leading-[1.6] text-[#58494f]">
                  {item.text}
                </p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* Two areas of expertise, coloured like the home page doors. */}
      <section
        aria-labelledby="about-expertise-title"
        className="bg-ivory pb-12 md:pb-16"
      >
        <Container>
          <h2
            id="about-expertise-title"
            className={cn(sectionTitle, 'mb-8 text-ink')}
          >
            {expertise.title}
          </h2>
          <div className="grid gap-4 md:grid-cols-2 md:gap-6">
            {expertise.areas.map((area) => {
              const tone = areaTones[area.tone];
              return (
                <article
                  key={area.title}
                  className={cn(
                    'flex flex-col gap-4 px-6 py-8 sm:px-9 md:py-10',
                    tone.box,
                  )}
                >
                  <h3 className="m-0 font-serif text-[28px] leading-[1.1] font-normal tracking-[-0.02em] md:text-[32px]">
                    {area.title}
                  </h3>
                  <p
                    className={cn('m-0 text-[15px] leading-[1.65]', tone.text)}
                  >
                    {area.text}
                  </p>
                  <ul className="m-0 list-disc pl-5 text-[15px] leading-[1.8]">
                    {area.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  <Action
                    link={area.link}
                    className={cn(
                      'mt-2 self-start text-[14px] underline-offset-4 hover:underline md:mt-auto',
                      focusRing,
                      tone.link,
                    )}
                  >
                    {area.link.label} <span aria-hidden="true">→</span>
                  </Action>
                </article>
              );
            })}
          </div>
        </Container>
      </section>

      {/* Principles, 2 × 2 on desktop. */}
      <section
        aria-labelledby="about-principles-title"
        className="bg-ivory pb-12 md:pb-16"
      >
        <Container>
          <Kicker>{principles.eyebrow}</Kicker>
          <h2
            id="about-principles-title"
            className={cn(sectionTitle, 'text-ink')}
          >
            {principles.title}
          </h2>
          <ol className="m-0 mt-8 grid list-none gap-x-12 p-0 md:grid-cols-2">
            {principles.items.map((item) => (
              <li key={item.title} className="border-t border-line py-6">
                <h3 className="m-0 font-serif text-[24px] leading-[1.2] font-normal text-wine">
                  {item.title}
                </h3>
                <p className="m-0 mt-2 max-w-[52ch] text-[15px] leading-[1.65] text-[#58494f]">
                  {item.text}
                </p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Professional collaborations: target of the hero's secondary button. */}
      <section
        id={aboutCollaborationId}
        aria-labelledby="about-collaboration-title"
        className="scroll-mt-6 bg-slate-soft py-12 text-[#2c3743] md:py-16"
      >
        <Container className="grid gap-8 md:grid-cols-2 md:gap-14">
          <div>
            <Kicker className="text-slate-muted">
              {collaboration.eyebrow}
            </Kicker>
            <h2
              id="about-collaboration-title"
              className={cn(sectionTitle, 'text-[#2c3743]')}
            >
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
              {collaboration.listTitle}
            </h3>
            <ul className="m-0 mt-3 list-none p-0">
              {collaboration.items.map((item) => (
                <li
                  key={item}
                  className="border-t border-slate-line py-3 text-[15px] leading-[1.5] text-slate-text"
                >
                  {item}
                </li>
              ))}
            </ul>
            <Action
              link={collaboration.link}
              className={cn(
                buttonBase,
                'mt-6 border border-slate bg-slate text-white hover:border-[#2c3743] hover:bg-[#2c3743] focus-visible:outline-slate',
              )}
            >
              {collaboration.link.label} <span aria-hidden="true">&nbsp;→</span>
            </Action>
            <a
              href={collaborationsPage.moreLink.href}
              className={cn(
                'mt-3 flex min-h-[44px] items-center text-[15px] font-semibold text-slate underline-offset-4 hover:underline focus-visible:outline-slate',
                focusRing,
              )}
            >
              {collaborationsPage.moreLink.label}&nbsp;
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </Container>
      </section>

      {/* Closing call to action, same width as the home page closing band. */}
      <section
        aria-labelledby="about-closing-title"
        className="bg-ivory pt-12 md:pt-16"
      >
        <div className="mx-auto bg-wine py-14 text-center text-[#f9efea] md:py-20 lg:w-[min(1180px,calc(100%-96px))]">
          <Container>
            <h2
              id="about-closing-title"
              className="m-0 font-serif text-[34px] leading-[1.08] font-normal tracking-[-0.02em] text-[#f9efea] md:text-[46px]"
            >
              {closing.title}
            </h2>
            <p className="mx-auto mt-4 max-w-[560px] text-[16px] leading-[1.7] text-[#f3e3dd]">
              {closing.text}
            </p>
            <div className="mx-auto mt-7 flex max-w-[420px] flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
              <Action
                link={closing.primary}
                className={cn(buttonBase, buttonStyles.cream)}
              />
              <Action
                link={closing.secondary}
                className={cn(buttonBase, buttonStyles.creamOutline)}
              />
            </div>
            <p className="m-0 mt-7 font-serif text-[20px] text-[#f3e3dd] italic">
              {closing.place}
            </p>
          </Container>
        </div>
      </section>
      <PageFooter />
    </PageShell>
  );
}
