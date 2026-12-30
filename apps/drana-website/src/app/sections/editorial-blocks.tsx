import { ReactNode } from 'react';
import { Container, cn } from '@org/ui';
import { ResponsiveImage, portraits } from '../../content/site-content';
import { DoctorPhoto } from './doctor-photo';
import { buttonBase, focusRing } from './page-action';

/**
 * Editorial blocks shared by the surgery hub and the aesthetics page. Each
 * direction keeps its own colours through `EditorialTone`.
 */
export type EditorialTone = 'surgery' | 'aesthetics';

interface ToneClasses {
  /** Section and block headings. */
  heading: string;
  /** Small serif titles of grid items. */
  itemTitle: string;
  /** Sans-serif titles (steps, FAQ questions, benefits). */
  strongTitle: string;
  text: string;
  muted: string;
  kicker: string;
  line: string;
  link: string;
  photoBg: string;
  /** Closing band background and text. */
  band: string;
  bandKicker: string;
  bandText: string;
  bandPrimary: string;
  bandSecondary: string;
}

export const editorialTones: Record<EditorialTone, ToneClasses> = {
  surgery: {
    heading: 'text-[#2c3743]',
    itemTitle: 'text-[#2c3743]',
    strongTitle: 'text-slate',
    text: 'text-slate-text',
    muted: 'text-slate-muted',
    kicker: 'text-slate-muted',
    line: 'border-slate-line',
    link: 'text-slate focus-visible:outline-slate',
    photoBg: 'bg-slate-pale',
    band: 'bg-slate text-ivory',
    bandKicker: 'text-slate-line',
    bandText: 'text-slate-soft',
    bandPrimary:
      'border border-ivory bg-ivory text-slate hover:bg-white focus-visible:outline-ivory',
    bandSecondary:
      'border border-ivory bg-transparent text-ivory hover:bg-white/10 focus-visible:outline-ivory',
  },
  aesthetics: {
    heading: 'text-ink',
    itemTitle: 'text-wine',
    strongTitle: 'text-wine',
    text: 'text-[#58494f]',
    muted: 'text-muted',
    kicker: 'text-muted',
    line: 'border-line',
    link: 'text-wine focus-visible:outline-wine',
    photoBg: 'bg-blush',
    band: 'bg-wine text-[#f9efea]',
    bandKicker: 'text-[#e8cfd3]',
    bandText: 'text-[#f3e3dd]',
    bandPrimary:
      'border border-[#f9efea] bg-[#f9efea] text-wine hover:bg-white focus-visible:outline-[#f9efea]',
    bandSecondary:
      'border border-[#f9efea] bg-transparent text-[#f9efea] hover:bg-[#f9efea]/10 focus-visible:outline-[#f9efea]',
  },
};

export const sectionTitleBase =
  'm-0 font-serif text-[32px] leading-[1.08] font-normal tracking-[-0.02em] md:text-[42px]';

export function sectionTitle(tone: EditorialTone) {
  return cn(sectionTitleBase, editorialTones[tone].heading);
}

/** Text link with an arrow, 44px touch target. */
export function textLinkClass(tone: EditorialTone) {
  return cn(
    'inline-flex min-h-[44px] items-center self-start text-[14px] underline-offset-4 hover:underline',
    focusRing,
    editorialTones[tone].link,
  );
}

export function Kicker({
  children,
  tone,
}: {
  children: ReactNode;
  /** Text colour class (cn does not merge conflicting classes). */
  tone: string;
}) {
  return (
    <p className={cn('m-0 mb-3 text-[11px] tracking-[0.17em] uppercase', tone)}>
      {children}
    </p>
  );
}

export interface TitledText {
  title: string;
  text: string;
}

/** Plain-language grid of patient concerns, with one call to action under it. */
export function ConcernGrid({
  tone,
  id,
  eyebrow,
  title,
  intro,
  items,
  cta,
  onCta,
}: {
  tone: EditorialTone;
  id: string;
  eyebrow: string;
  title: string;
  intro?: string;
  items: TitledText[];
  cta: string;
  onCta: () => void;
}) {
  const t = editorialTones[tone];

  return (
    <section aria-labelledby={id} className="bg-ivory pb-12 md:pb-16">
      <Container className="border-t border-line pt-10 md:pt-14">
        <Kicker tone={t.kicker}>{eyebrow}</Kicker>
        <h2 id={id} className={sectionTitle(tone)}>
          {title}
        </h2>
        {intro ? (
          <p
            className={cn(
              'm-0 mt-3 max-w-[70ch] text-[16px] leading-[1.7]',
              t.text,
            )}
          >
            {intro}
          </p>
        ) : null}
        <ul className="m-0 mt-6 grid list-none gap-x-10 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li key={item.title} className={cn('border-t py-5', t.line)}>
              <h3
                className={cn(
                  'm-0 font-serif text-[21px] leading-[1.25] font-normal',
                  t.itemTitle,
                )}
              >
                {item.title}
              </h3>
              <p className={cn('m-0 mt-1.5 text-[15px] leading-[1.6]', t.text)}>
                {item.text}
              </p>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={cn(
            textLinkClass(tone),
            'mt-3 cursor-pointer border-0 bg-transparent p-0 font-semibold',
          )}
          onClick={onCta}
        >
          {cta}&nbsp;<span aria-hidden="true">→</span>
        </button>
      </Container>
    </section>
  );
}

/** Compact doctor block: photo on the left (about a third), text on the right. */
export function DoctorBlock({
  tone,
  id,
  eyebrow,
  title,
  name,
  subtitle,
  paragraphs,
  link,
  image = portraits.doctor,
}: {
  tone: EditorialTone;
  id: string;
  eyebrow: string;
  title: string;
  /** Shown under the title when the title is not the doctor's name. */
  name?: string;
  subtitle: string;
  paragraphs: string[];
  link: { label: string; href: string };
  image?: ResponsiveImage;
}) {
  const t = editorialTones[tone];
  const orientation = image.orientation ?? 'portrait';
  const layout = {
    portrait: {
      grid: 'md:grid-cols-[0.36fr_0.64fr]',
      frame: 'aspect-[2/3] max-w-[360px]',
      sizes: '(max-width: 800px) 100vw, 36vw',
    },
    square: {
      grid: 'md:grid-cols-[0.42fr_0.58fr]',
      frame: 'aspect-square max-w-[480px]',
      sizes: '(max-width: 800px) 100vw, 42vw',
    },
    landscape: {
      grid: 'md:grid-cols-[0.48fr_0.52fr]',
      frame: 'aspect-[6/5] max-w-[560px]',
      sizes: '(max-width: 800px) 100vw, 48vw',
    },
  }[orientation];

  return (
    <section aria-labelledby={id} className="bg-ivory pb-12 md:pb-16">
      <Container
        className={cn('grid items-center gap-8 md:gap-14', layout.grid)}
      >
        <div
          className={cn(
            'mx-auto w-full md:max-w-none',
            layout.frame,
            t.photoBg,
          )}
        >
          <DoctorPhoto image={image} sizes={layout.sizes} />
        </div>
        <div>
          <Kicker tone={t.kicker}>{eyebrow}</Kicker>
          <h2 id={id} className={sectionTitle(tone)}>
            {title}
          </h2>
          {name ? (
            <p
              className={cn(
                'm-0 mt-4 font-serif text-[22px] leading-[1.2]',
                t.itemTitle,
              )}
            >
              {name}
            </p>
          ) : null}
          <p className={cn('m-0 mt-2 text-[15px]', t.muted)}>{subtitle}</p>
          {paragraphs.map((paragraph) => (
            <p
              key={paragraph}
              className={cn(
                'm-0 mt-4 max-w-[60ch] text-[16px] leading-[1.7]',
                t.text,
              )}
            >
              {paragraph}
            </p>
          ))}
          <a
            href={link.href}
            className={cn(textLinkClass(tone), 'mt-3 font-semibold')}
          >
            {link.label}&nbsp;
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </Container>
    </section>
  );
}

/** Title on the left, discreetly numbered steps (01, 02…) on the right. */
export function NumberedSteps({
  tone,
  id,
  eyebrow,
  title,
  steps,
}: {
  tone: EditorialTone;
  id: string;
  eyebrow?: string;
  title: string;
  steps: TitledText[];
}) {
  const t = editorialTones[tone];

  return (
    <section aria-labelledby={id} className="bg-ivory py-12 md:py-16">
      <Container className="grid gap-8 md:grid-cols-[0.8fr_1.2fr] md:gap-14">
        <div>
          {eyebrow ? <Kicker tone={t.kicker}>{eyebrow}</Kicker> : null}
          <h2 id={id} className={sectionTitle(tone)}>
            {title}
          </h2>
        </div>
        <ol className="m-0 list-none p-0">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className={cn(
                'grid grid-cols-[44px_1fr] gap-x-3 border-t py-5 md:grid-cols-[56px_1fr]',
                t.line,
              )}
            >
              <span
                aria-hidden="true"
                className={cn('font-serif text-[20px] leading-[1.3]', t.muted)}
              >
                {String(index + 1).padStart(2, '0')}
              </span>
              <div>
                <h3
                  className={cn('m-0 text-[17px] font-semibold', t.strongTitle)}
                >
                  {step.title}
                </h3>
                <p
                  className={cn('m-0 mt-1.5 text-[15px] leading-[1.7]', t.text)}
                >
                  {step.text}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}

/** FAQ with native details/summary: keyboard accessible without scripts. */
export function FaqAccordion({
  tone,
  id,
  title,
  intro,
  items,
}: {
  tone: EditorialTone;
  id: string;
  title: string;
  intro: string;
  items: { question: string; answer: string }[];
}) {
  const t = editorialTones[tone];

  return (
    <section
      id="intrebari"
      aria-labelledby={id}
      className="bg-ivory pb-12 md:pb-16"
    >
      <Container className="grid gap-8 border-t border-line pt-10 md:grid-cols-[0.8fr_1.2fr] md:gap-14 md:pt-14">
        <div>
          <h2 id={id} className={sectionTitle(tone)}>
            {title}
          </h2>
          <p className={cn('m-0 mt-3 text-[16px] leading-[1.7]', t.text)}>
            {intro}
          </p>
        </div>
        <div className={cn('border-b', t.line)}>
          {items.map((item) => (
            <details
              key={item.question}
              className={cn('group border-t', t.line)}
            >
              <summary
                className={cn(
                  'flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 py-4 text-[16px] font-semibold [&::-webkit-details-marker]:hidden',
                  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2',
                  t.strongTitle,
                  t.link,
                )}
              >
                <h3 className="m-0 text-[16px] font-semibold">
                  {item.question}
                </h3>
                <span
                  aria-hidden="true"
                  className={cn(
                    'shrink-0 text-[22px] leading-none font-normal group-open:hidden',
                    t.muted,
                  )}
                >
                  +
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'hidden shrink-0 text-[22px] leading-none font-normal group-open:inline',
                    t.muted,
                  )}
                >
                  −
                </span>
              </summary>
              <p className={cn('m-0 pb-5 text-[15px] leading-[1.7]', t.text)}>
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

export interface BandAction {
  label: string;
  onClick: () => void;
}

/** Closing call to action, capped at the width of the home page bands. */
export function ClosingBand({
  tone,
  id,
  eyebrow,
  title,
  text,
  primary,
  secondary,
  link,
  place,
}: {
  tone: EditorialTone;
  id: string;
  eyebrow?: string;
  title: string;
  text: string;
  primary: BandAction;
  secondary?: BandAction;
  /** Optional external link shown under the buttons (e.g. Instagram). */
  link?: { label: string; href: string };
  place: string;
}) {
  const t = editorialTones[tone];

  return (
    <section aria-labelledby={id} className="bg-ivory">
      <div
        className={cn(
          'mx-auto py-14 text-center md:py-20 lg:w-[min(1180px,calc(100%-96px))]',
          t.band,
        )}
      >
        <Container>
          {eyebrow ? <Kicker tone={t.bandKicker}>{eyebrow}</Kicker> : null}
          <h2
            id={id}
            className="m-0 font-serif text-[34px] leading-[1.08] font-normal tracking-[-0.02em] md:text-[46px]"
          >
            {title}
          </h2>
          <p
            className={cn(
              'mx-auto mt-4 max-w-[560px] text-[16px] leading-[1.7]',
              t.bandText,
            )}
          >
            {text}
          </p>
          <div className="mx-auto mt-7 flex max-w-[420px] flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
            <button
              type="button"
              className={cn(buttonBase, t.bandPrimary)}
              onClick={primary.onClick}
            >
              {primary.label}
            </button>
            {secondary ? (
              <button
                type="button"
                className={cn(buttonBase, t.bandSecondary)}
                onClick={secondary.onClick}
              >
                {secondary.label}
              </button>
            ) : null}
          </div>
          {link ? (
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                'mt-5 inline-flex min-h-[44px] items-center text-[15px] underline underline-offset-4 transition-opacity hover:opacity-70',
                t.bandText,
              )}
            >
              {link.label}
            </a>
          ) : null}
          <p
            className={cn('m-0 mt-7 font-serif text-[20px] italic', t.bandText)}
          >
            {place}
          </p>
        </Container>
      </div>
    </section>
  );
}
