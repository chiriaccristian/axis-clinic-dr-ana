import { ReactNode } from 'react';
import { Container, cn } from '@org/ui';
import { doctor, paths, surgery } from '../../content/site-content';
import { openWhatsApp } from '../layout/page-shell';

export const surgeryButtonClass =
  'inline-flex cursor-pointer items-center border-0 bg-slate px-[22px] py-[15px] text-[14px] text-white no-underline transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate';

const outlineButtonClass =
  'inline-flex items-center border border-slate px-[22px] py-[14px] text-[14px] text-slate no-underline hover:bg-white/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate';

export interface Crumb {
  label: string;
  href?: string;
}

const crumbTones = {
  surgery: { nav: 'text-slate-muted', link: 'text-[#2c3743]' },
  aesthetics: { nav: 'text-muted', link: 'text-wine' },
} as const;

/** Breadcrumb trail of the surgery pages (and, with tone, the aesthetics page). */
export function Breadcrumbs({
  crumbs,
  tone = 'surgery',
}: {
  crumbs: Crumb[];
  tone?: keyof typeof crumbTones;
}) {
  return (
    <nav
      aria-label="Navigare secundară"
      className={`mb-5 text-[13px] ${crumbTones[tone].nav}`}
    >
      {crumbs.map((crumb, index) => (
        <span key={crumb.label}>
          {index > 0 ? ' / ' : null}
          {crumb.href ? (
            <a
              href={crumb.href}
              className={`${crumbTones[tone].link} underline`}
            >
              {crumb.label}
            </a>
          ) : (
            <span aria-current="page">{crumb.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export interface SurgeryHeroProps {
  crumbs: Crumb[];
  title: ReactNode;
  intro: string;
  whatsappMessage: string;
}

/** Light blue-grey hero shared by the surgery hub and its service pages. */
export function SurgeryHero({
  crumbs,
  title,
  intro,
  whatsappMessage,
}: SurgeryHeroProps) {
  return (
    <section className="bg-slate-soft py-12 text-[#2c3743] md:py-20">
      <Container className="grid items-end gap-10 md:grid-cols-[1.2fr_0.8fr]">
        <div>
          <Breadcrumbs crumbs={crumbs} />
          <h1 className="m-0 font-serif text-[40px] leading-[1.05] font-normal tracking-[-0.03em] md:text-[56px]">
            {title}
          </h1>
          <p className="mt-5 max-w-[60ch] text-[17px] leading-[1.6] text-slate-text">
            {intro}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              className={surgeryButtonClass}
              onClick={() => openWhatsApp(whatsappMessage, 'surgery')}
            >
              Programează o consultație
            </button>
            <a href={paths.collaborations} className={outlineButtonClass}>
              {surgery.dentistsLabel}
            </a>
          </div>
          <p className="m-0 mt-6 max-w-[60ch] border-t border-[#c3cdd7] pt-4 text-[14px] leading-[1.6] text-slate-text">
            {doctor.byline}{' '}
            <strong className="font-semibold text-[#2c3743]">
              {doctor.fullName}
            </strong>
            , {doctor.title.toLowerCase()}.{' '}
            <a
              href={paths.about}
              className="whitespace-nowrap text-[#2c3743] underline underline-offset-4 hover:no-underline"
            >
              {doctor.profileLink}
            </a>
          </p>
        </div>
        <ul className="m-0 grid list-none gap-2.5 p-0 text-[14px] text-slate">
          {surgery.facts.map((fact) => (
            <li key={fact} className="border-t border-[#c3cdd7] pt-2.5">
              {fact}
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

export interface StepListProps {
  steps: { title: string; text: string }[];
  className?: string;
}

export function StepList({ steps, className }: StepListProps) {
  return (
    <ol className={cn('m-0 grid list-none gap-6 p-0', className)}>
      {steps.map((step) => (
        <li key={step.title} className="border-t-2 border-slate-muted pt-4">
          <h3 className="m-0 mb-1.5 text-[17px] font-semibold text-slate">
            {step.title}
          </h3>
          <p className="m-0 text-[15px] leading-[1.7] text-slate-text">
            {step.text}
          </p>
        </li>
      ))}
    </ol>
  );
}

export function SurgeryHeading({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h2
      className={cn(
        'm-0 font-serif text-[34px] leading-[1.05] font-normal tracking-[-0.02em] text-ink md:text-[44px]',
        className,
      )}
    >
      {children}
    </h2>
  );
}
