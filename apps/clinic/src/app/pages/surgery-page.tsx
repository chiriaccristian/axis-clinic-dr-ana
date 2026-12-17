import { Container } from '@org/ui';
import {
  brand,
  paths,
  surgery,
  surgeryServicePath,
} from '../../content/site-content';
import { trackBookingConversion } from '../google-tags';
import { PageFooter, PageShell } from '../layout/page-shell';
import {
  StepList,
  SurgeryHeading,
  SurgeryHero,
  surgeryButtonClass,
} from '../sections/surgery-blocks';

/** Hub of the oral and maxillofacial surgery line (/chirurgie-maxilo-faciala). */
export function SurgeryPage() {
  return (
    <PageShell current="surgery" whatsappMessage={surgery.whatsappMessage}>
      <SurgeryHero
        crumbs={[
          { label: 'Acasă', href: paths.home },
          { label: 'Chirurgie maxilo-facială' },
        ]}
        title={
          <>
            {surgery.title} <em>{surgery.titleEm}</em>
          </>
        }
        intro={surgery.intro}
        whatsappMessage={surgery.whatsappMessage}
      />

      <section className="bg-ivory py-14 md:py-24">
        <Container>
          <SurgeryHeading>Ce tratez</SurgeryHeading>
          <div className="mt-9 grid gap-5 md:grid-cols-3">
            {surgery.services.map((service) => (
              <a
                key={service.slug}
                href={surgeryServicePath(service.slug)}
                className="flex flex-col gap-3 border border-slate-line bg-white p-7 no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate"
              >
                <h3 className="m-0 font-serif text-[26px] leading-[1.1] font-normal text-slate">
                  {service.title}
                </h3>
                <ul className="m-0 list-disc pl-5 text-[15px] leading-[1.7] text-slate-text">
                  {service.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <span className="mt-auto text-[14px] font-semibold text-slate-muted">
                  Indicații, consultație, recuperare →
                </span>
              </a>
            ))}
          </div>
        </Container>
      </section>

      <section id="colaborare" className="bg-slate-pale py-14 md:py-24">
        <Container className="grid gap-10 md:grid-cols-2 md:gap-16">
          <div>
            <p className="m-0 mb-4 text-[13px] text-slate-muted">
              {surgery.collaboration.kicker}
            </p>
            <SurgeryHeading>{surgery.collaboration.title}</SurgeryHeading>
            <p className="mt-5 max-w-[60ch] text-[17px] leading-[1.6] text-slate-text">
              {surgery.collaboration.text}
            </p>
            <a
              href={`mailto:${brand.email}`}
              onClick={() => trackBookingConversion('email')}
              className={`mt-6 ${surgeryButtonClass}`}
            >
              {surgery.collaboration.cta}
            </a>
            <p className="mt-3 text-[14px] text-slate-muted">{brand.email}</p>
          </div>
          <StepList steps={surgery.collaboration.steps} />
        </Container>
      </section>

      <section className="bg-ivory py-14 md:py-24">
        <Container className="grid gap-10 md:grid-cols-[0.8fr_1.2fr] md:gap-16">
          <SurgeryHeading>Cum decurge</SurgeryHeading>
          <StepList steps={surgery.howItWorks} />
        </Container>
      </section>
      <PageFooter />
    </PageShell>
  );
}
