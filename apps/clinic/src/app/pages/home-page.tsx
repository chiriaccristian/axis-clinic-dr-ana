import { Container, Section, cn } from '@org/ui';
import {
  Direction,
  DirectionTone,
  directions,
  doctor,
  home,
} from '../../content/site-content';
import { PageFooter, PageShell } from '../layout/page-shell';
import { DoctorPhoto } from '../sections/doctor-photo';

const doorTones: Record<
  DirectionTone,
  { door: string; kicker: string; cta: string }
> = {
  beige: {
    door: 'bg-beige text-ink',
    kicker: 'text-muted',
    cta: 'bg-wine text-white',
  },
  slate: {
    door: 'bg-slate-soft text-[#2c3743]',
    kicker: 'text-slate-muted',
    cta: 'bg-slate text-white',
  },
  sage: {
    door: 'bg-sage text-ink',
    kicker: 'text-muted',
    cta: 'bg-ink text-white',
  },
};

function Door({ direction }: { direction: Direction }) {
  const tone = doorTones[direction.tone];

  return (
    <a
      href={direction.href}
      className={cn(
        'group flex flex-col justify-end gap-4 p-7 no-underline md:p-12',
        'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-wine',
        tone.door,
      )}
    >
      <span className={cn('text-[13px]', tone.kicker)}>{direction.kicker}</span>
      <h2 className="m-0 font-serif text-[40px] leading-[1.02] font-normal tracking-[-0.03em] md:text-[46px]">
        {direction.title}
        <em className="block">{direction.titleEm}</em>
      </h2>
      <ul className="m-0 list-disc pl-5 text-[15px] leading-[1.7] opacity-90">
        {direction.highlights.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <span
        className={cn(
          'mt-2 self-start px-[22px] py-[15px] text-[12px] transition-opacity group-hover:opacity-90',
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

  return (
    <PageShell>
      <Section tone="ivory" className="py-11 text-center md:py-16">
        <Container>
          <h1 className="m-0 font-serif text-[40px] leading-[1.05] font-normal tracking-[-0.03em] text-ink md:text-[58px]">
            {home.title}
            <em className="block">{home.titleEm}</em>
          </h1>
          <p className="mx-auto mt-5 max-w-[640px] text-[16px] leading-[1.7] text-muted">
            {home.intro}
          </p>
        </Container>
      </Section>

      <section className="grid md:min-h-[560px] md:grid-cols-[1fr_0.9fr_1fr]">
        {first ? <Door direction={first} /> : null}
        <figure className="relative order-first m-0 h-[420px] bg-blush md:order-none md:h-auto">
          <DoctorPhoto priority />
          <figcaption className="absolute inset-x-4 bottom-4 bg-ivory/90 px-4 py-3 text-[13px] text-ink">
            <strong className="block font-serif text-[22px] font-normal">
              {doctor.fullName}
            </strong>
            {doctor.title}
          </figcaption>
        </figure>
        {rest.map((direction) => (
          <Door key={direction.id} direction={direction} />
        ))}
      </section>

      <Section tone="ivory" className="py-14 md:py-24">
        <Container className="grid gap-7 md:grid-cols-3">
          {home.facts.map((fact) => (
            <div key={fact.title} className="border-t border-line pt-4">
              <h3 className="m-0 mb-3 font-serif text-[30px] leading-[1.1] font-normal text-wine md:text-[34px]">
                {fact.title}
              </h3>
              <p className="m-0 text-[15px] leading-[1.7] text-[#5d4b52]">
                {fact.text}
              </p>
              {fact.link ? (
                <a
                  href={fact.link.href}
                  className="mt-1 inline-block text-[15px] text-wine no-underline hover:underline"
                >
                  {fact.link.label} →
                </a>
              ) : null}
            </div>
          ))}
        </Container>
      </Section>
      <PageFooter />
    </PageShell>
  );
}
