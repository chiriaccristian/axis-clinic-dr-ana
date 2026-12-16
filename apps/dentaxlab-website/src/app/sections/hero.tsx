import { hero } from '../../content/site-content';
import { PhoneMockup } from '../components/phone-mockup';
import { QrLabel } from '../components/qr-label';

export function Hero() {
  return (
    <section id="top" className="band hero-glow pt-[clamp(32px,5vw,72px)]">
      <div className="content grid items-center gap-[clamp(24px,5vw,72px)] lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <h1 className="text-[clamp(36px,5.2vw,58px)] font-extrabold">
            {hero.title}
          </h1>
          <p className="mt-5.5 max-w-[34em] text-[clamp(17px,1.5vw,19px)] text-muted">
            {hero.lead}
          </p>
          <div className="mt-7.5 flex flex-wrap gap-3">
            <a
              href={hero.primaryCta.href}
              className="button bg-teal text-on-teal"
            >
              {hero.primaryCta.label}
            </a>
            <a
              href={hero.secondaryCta.href}
              className="button border border-edge text-ink"
            >
              {hero.secondaryCta.label}
            </a>
          </div>
          <ul className="mt-8.5 flex flex-wrap gap-x-5.5 gap-y-2.5 text-sm text-muted">
            {hero.facts.map((fact) => (
              <li key={fact} className="flex items-center gap-2">
                <span
                  className="size-1.75 rounded-full bg-teal"
                  aria-hidden="true"
                />
                {fact}
              </li>
            ))}
          </ul>
        </div>
        <figure className="m-0">
          <div className="relative flex justify-center pt-2.5 pb-10">
            <PhoneMockup />
            <QrLabel />
          </div>
          <figcaption className="mt-1.5 text-center text-[13px] text-muted">
            {hero.sampleNote}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
