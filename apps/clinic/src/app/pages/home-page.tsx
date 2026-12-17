import { ReactNode } from 'react';
import { Container, Section, cn } from '@org/ui';
import {
  Direction,
  DirectionTone,
  HomeLink,
  directions,
  home,
} from '../../content/site-content';
import { PageFooter, PageShell, openWhatsApp } from '../layout/page-shell';
import { DoctorPhoto } from '../sections/doctor-photo';

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

/** Button sizes shared by every call to action on the page (44px+ touch target). */
const buttonBase = cn(
  'inline-flex min-h-[46px] cursor-pointer items-center justify-center px-[22px] py-[13px] text-center text-[12px] no-underline transition-colors',
  focusRing,
);

const buttonStyles = {
  primary:
    'border border-wine bg-wine text-white hover:bg-ink focus-visible:outline-wine',
  outline:
    'border border-wine bg-transparent text-wine hover:bg-wine hover:text-white focus-visible:outline-wine',
  cream:
    'border border-[#f9efea] bg-[#f9efea] text-wine hover:bg-white focus-visible:outline-[#f9efea]',
  creamOutline:
    'border border-[#f9efea] bg-transparent text-[#f9efea] hover:bg-[#f9efea]/10 focus-visible:outline-[#f9efea]',
} as const;

interface ActionProps {
  link: HomeLink;
  className: string;
  children?: ReactNode;
}

/** A link to a page or anchor, or a button that opens WhatsApp with a prepared message. */
function Action({ link, className, children }: ActionProps) {
  const content = children ?? link.label;

  if (link.href) {
    return (
      <a href={link.href} className={className}>
        {content}
      </a>
    );
  }

  return (
    <button
      type="button"
      className={className}
      onClick={() => openWhatsApp(link.whatsapp)}
    >
      {content}
    </button>
  );
}

const doorTones: Record<
  DirectionTone,
  { door: string; kicker: string; text: string; cta: string }
> = {
  beige: {
    door: 'bg-beige text-ink',
    kicker: 'text-muted',
    text: 'text-[#5d4b52]',
    cta: 'bg-wine text-white group-hover:bg-ink',
  },
  slate: {
    door: 'bg-slate-soft text-[#2c3743]',
    kicker: 'text-slate-muted',
    text: 'text-slate-text',
    cta: 'bg-slate text-white group-hover:bg-[#2c3743]',
  },
  sage: {
    door: 'bg-sage text-ink',
    kicker: 'text-muted',
    text: 'text-[#5d4b52]',
    cta: 'bg-ink text-white',
  },
};

function Door({ direction }: { direction: Direction }) {
  const tone = doorTones[direction.tone];

  return (
    <a
      href={direction.href}
      className={cn(
        'group flex flex-col gap-4 px-6 py-9 no-underline sm:px-10 md:px-12 md:py-14',
        'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-wine',
        tone.door,
      )}
    >
      <span className={cn('text-[13px]', tone.kicker)}>{direction.kicker}</span>
      <h2 className="m-0 font-serif text-[36px] leading-[1.02] font-normal tracking-[-0.03em] md:text-[44px]">
        {direction.title}
        <em className="block">{direction.titleEm}</em>
      </h2>
      <p className={cn('m-0 text-[15px] leading-[1.6]', tone.text)}>
        {direction.description}
      </p>
      <ul className="m-0 list-disc pl-5 text-[15px] leading-[1.75]">
        {direction.highlights.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {/* On desktop mt-auto keeps both doors' buttons on the same line. */}
      <span
        className={cn(
          'mt-2 inline-flex min-h-[46px] items-center self-start px-[22px] py-[13px] text-[12px] transition-colors md:mt-auto',
          tone.cta,
        )}
      >
        {direction.cta}
      </span>
    </a>
  );
}

export function HomePage() {
  const [first, ...rest] = directions;
  const { closing } = home;

  return (
    <PageShell ctaLabel={home.headerCta} whatsappMessage={home.bookingWhatsapp}>
      <Section tone="ivory" className="py-8 text-center md:py-12">
        <Container>
          <p className="m-0 mb-5 text-[12px] tracking-[0.17em] text-muted uppercase md:mb-6">
            {home.eyebrow}
          </p>
          <h1 className="m-0 font-serif text-[36px] leading-[1.06] font-normal tracking-[-0.03em] text-ink sm:text-[48px] md:text-[58px]">
            {home.title}
            <em className="block">{home.titleEm}</em>
          </h1>
          <p className="mx-auto mt-5 max-w-[640px] text-[16px] leading-[1.7] text-muted">
            {home.intro}
          </p>
          <div className="mx-auto mt-7 flex max-w-[420px] flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
            <Action
              link={home.primaryCta}
              className={cn(buttonBase, buttonStyles.primary)}
            />
            <Action
              link={home.secondaryCta}
              className={cn(buttonBase, buttonStyles.outline)}
            />
          </div>
        </Container>
      </Section>

      <section
        aria-label="Specializări"
        className="grid md:grid-cols-2 lg:min-h-[540px] lg:grid-cols-[1fr_0.9fr_1fr]"
      >
        {first ? <Door direction={first} /> : null}
        <figure className="relative order-first m-0 flex h-[480px] flex-col bg-blush md:col-span-2 md:h-[600px] lg:order-none lg:col-span-1 lg:h-auto">
          {/* The photo fills the column without setting its height, so the doors decide it. */}
          <div className="relative min-h-0 w-full flex-1 md:mx-auto md:max-w-[440px] lg:max-w-none">
            <div className="absolute inset-0">
              <DoctorPhoto priority />
            </div>
          </div>
          <figcaption className="bg-ivory px-5 py-3.5 text-[13px] leading-[1.5] text-ink">
            <strong className="block font-serif text-[22px] font-normal">
              {home.photoCaption.name}
            </strong>
            {home.photoCaption.title}
          </figcaption>
        </figure>
        {rest.map((direction) => (
          <Door key={direction.id} direction={direction} />
        ))}
      </section>

      <Section tone="ivory" className="pt-12 pb-10 md:pt-16 md:pb-14">
        <Container className="grid gap-9 md:grid-cols-3 md:gap-7">
          {home.facts.map((fact) => (
            <div
              key={fact.title}
              id={fact.id}
              className="flex scroll-mt-6 flex-col border-t border-line pt-4"
            >
              <h2 className="m-0 mb-3 font-serif text-[28px] leading-[1.1] font-normal text-wine md:text-[32px]">
                {fact.title}
              </h2>
              <p className="m-0 text-[15px] leading-[1.7] text-[#5d4b52]">
                {fact.text}
              </p>
              <Action
                link={fact.link}
                className={cn(
                  'mt-auto inline-flex min-h-[44px] cursor-pointer items-center self-start border-0 bg-transparent p-0 pt-3 text-left font-[inherit] text-[15px] text-wine no-underline hover:underline',
                  focusRing,
                  'focus-visible:outline-wine',
                )}
              >
                {fact.link.label} →
              </Action>
            </div>
          ))}
        </Container>
      </Section>

      <Section tone="wine" className="py-14 text-center md:py-20">
        <Container>
          <h2 className="m-0 font-serif text-[34px] leading-[1.08] font-normal tracking-[-0.02em] text-[#f9efea] md:text-[46px]">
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
      </Section>
      <PageFooter />
    </PageShell>
  );
}
