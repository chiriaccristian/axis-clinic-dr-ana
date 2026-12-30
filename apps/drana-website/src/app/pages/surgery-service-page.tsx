import { Navigate, useParams } from 'react-router-dom';
import { Container } from '@org/ui';
import { brand, paths, phoneHref, surgery } from '../../content/site-content';
import { trackContact } from '../google-tags';
import { PageFooter, PageShell, openWhatsApp } from '../layout/page-shell';
import {
  SurgeryHeading,
  SurgeryHero,
  surgeryButtonClass,
} from '../sections/surgery-blocks';

const subheadingClass = 'm-0 font-serif text-[26px] font-normal text-slate';
const listClass =
  'm-0 mt-3 list-disc pl-5 text-[16px] leading-[1.7] text-[#40484f] [&_li]:mb-2';

/** One surgery service (/chirurgie-maxilo-faciala/:slug). */
export function SurgeryServicePage() {
  const { slug } = useParams();
  const service = surgery.services.find((item) => item.slug === slug);

  if (!service) {
    return <Navigate to={paths.surgery} replace />;
  }

  const message = `Bună ziua! Aș dori o consultație pentru ${service.title.toLowerCase()}.`;

  return (
    <PageShell current="surgery" whatsappMessage={message}>
      <SurgeryHero
        crumbs={[
          { label: 'Acasă', href: paths.home },
          { label: 'Chirurgie maxilo-facială', href: paths.surgery },
          { label: service.title },
        ]}
        title={service.title}
        intro={service.intro}
        whatsappMessage={message}
      />

      <section className="bg-ivory py-14 md:py-24">
        <Container className="grid gap-10 md:grid-cols-2 md:gap-16">
          <div>
            <SurgeryHeading>Ce include</SurgeryHeading>
            <ul className={listClass}>
              {service.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <h3 className={`mt-9 ${subheadingClass}`}>Când e indicată</h3>
            <ul className={listClass}>
              {service.indications.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className={subheadingClass}>Consultația</h3>
            <p className="mt-3 text-[16px] leading-[1.7] text-[#40484f]">
              {service.consultation}
            </p>
            <h3 className={`mt-8 ${subheadingClass}`}>Recuperarea</h3>
            <p className="mt-3 text-[16px] leading-[1.7] text-[#40484f]">
              {service.recovery}
            </p>
          </div>
        </Container>
      </section>

      {service.faq.length ? (
        <section id="intrebari" className="bg-slate-pale py-14 md:py-24">
          <Container className="grid gap-10 md:grid-cols-2 md:gap-16">
            <SurgeryHeading>Întrebări frecvente</SurgeryHeading>
            <dl className="m-0 border-t border-slate-line">
              {service.faq.map((item) => (
                <div
                  key={item.question}
                  className="border-b border-slate-line py-4"
                >
                  <dt className="text-[16px] font-semibold text-slate">
                    {item.question}
                  </dt>
                  <dd className="m-0 mt-2 text-[15px] leading-[1.7] text-slate-text">
                    {item.answer}
                  </dd>
                </div>
              ))}
            </dl>
          </Container>
        </section>
      ) : null}

      <section className="bg-ivory py-14 md:py-20">
        <Container>
          <div className="flex flex-wrap items-center justify-between gap-5 bg-slate-soft p-8 md:p-10">
            <div>
              <h2 className="m-0 font-serif text-[28px] font-normal text-[#2c3743]">
                Programează o consultație
              </h2>
              <p className="m-0 mt-1.5 text-slate-text">
                Pe WhatsApp sau la{' '}
                <a
                  href={phoneHref()}
                  className="whitespace-nowrap text-slate underline underline-offset-4 hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate"
                  onClick={() => trackContact('surgery', 'phone')}
                >
                  {brand.phone}
                </a>
              </p>
            </div>
            <button
              type="button"
              className={surgeryButtonClass}
              onClick={() => openWhatsApp(message, 'surgery')}
            >
              Scrie pe WhatsApp
            </button>
          </div>
        </Container>
      </section>
      <PageFooter current="surgery" />
    </PageShell>
  );
}
