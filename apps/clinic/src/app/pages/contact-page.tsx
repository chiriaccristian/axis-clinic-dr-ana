import { Container, cn } from '@org/ui';
import { brand, contactPage, surgery } from '../../content/site-content';
import { trackBookingConversion } from '../google-tags';
import { PageFooter, PageShell, openWhatsApp } from '../layout/page-shell';
import { surgeryButtonClass } from '../sections/surgery-blocks';

const cardClass = 'flex flex-col gap-2 border bg-white p-6';
const cardTitleClass = 'm-0 font-serif text-[24px] font-normal';

export function ContactPage() {
  const phoneHref = `tel:${brand.phone.replace(/\s/g, '')}`;

  return (
    <PageShell current="contact">
      <section className="bg-ivory py-12 md:py-20">
        <Container>
          <h1 className="m-0 font-serif text-[44px] leading-[1.05] font-normal tracking-[-0.03em] text-ink md:text-[58px]">
            {contactPage.title}
          </h1>
          <p className="mt-4 max-w-[60ch] text-[17px] leading-[1.6] text-[#5d4b52]">
            {contactPage.intro}
          </p>

          <div className="mt-9 grid gap-5 md:grid-cols-3">
            <div className={cn(cardClass, 'border-line')}>
              <h2 className={cn(cardTitleClass, 'text-wine')}>
                Estetică facială
              </h2>
              <address className="not-italic text-[15px] text-[#5d4b52]">
                {brand.addressName}, {brand.address}, {brand.city}
                <br />
                <a
                  href={brand.mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#8b6871] underline"
                >
                  Vezi locația pe hartă
                </a>
              </address>
              <button
                type="button"
                className="mt-auto self-start cursor-pointer border-0 bg-wine px-[22px] py-[15px] text-[12px] text-white"
                onClick={() => openWhatsApp(contactPage.aestheticsWhatsapp)}
              >
                WhatsApp estetică
              </button>
            </div>

            <div className={cn(cardClass, 'border-slate-line')}>
              <h2 className={cn(cardTitleClass, 'text-slate')}>
                Chirurgie maxilo-facială
              </h2>
              <p className="m-0 text-[15px] text-slate-text">
                {contactPage.surgeryLocation}
              </p>
              <button
                type="button"
                className={cn('mt-auto self-start', surgeryButtonClass)}
                onClick={() => openWhatsApp(surgery.whatsappMessage)}
              >
                WhatsApp chirurgie
              </button>
            </div>

            <div className={cn(cardClass, 'border-line')}>
              <h2 className={cn(cardTitleClass, 'text-ink')}>
                {contactPage.dentistsTitle}
              </h2>
              <p className="m-0 text-[15px] text-[#5d4b52]">
                {contactPage.dentistsText}
              </p>
              <p className="m-0 mt-auto text-[15px]">
                <a
                  href={`mailto:${brand.email}`}
                  onClick={() => trackBookingConversion('email')}
                  className="text-wine underline"
                >
                  {brand.email}
                </a>
                <br />
                <a
                  href={phoneHref}
                  onClick={() => trackBookingConversion('phone')}
                  className="text-wine underline"
                >
                  {brand.phone}
                </a>
              </p>
            </div>
          </div>
        </Container>
      </section>
      <PageFooter />
    </PageShell>
  );
}
